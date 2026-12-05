"""Export the MVP's selected art and idle bytecode. Standard library only.

The idle program is executed by the browser VM. Other actions supply visual
poses ONLY: the prototype defines their playback and gameplay separately.
Original containers and executables never enter the public directory.
"""
import colorsys
import hashlib
import json
import os
from pathlib import Path
import re
import struct
import sys
import zlib

ROOT = Path(__file__).resolve().parents[1]
RESEARCH = ROOT / "scwu-web-handoff/research"
sys.path.insert(0, str(RESEARCH / "tools"))
sys.dont_write_bytecode = True
from scwu_images import Container, indexed_png
from scwu_animation import Program, StandingVM, display_record

PUBLIC = ROOT / "public/assets"
GENERATED = ROOT / "src/game/generated"
FIXTURES = ROOT / "src/game/__fixtures__"


def s8(record, offset):
    return struct.unpack_from("<b", record, offset)[0]


def s16(record, offset):
    return struct.unpack_from("<h", record, offset)[0]


def u16(record, offset):
    return struct.unpack_from("<H", record, offset)[0]


# The op 0x1f globals (0x4456b0) the match keeps beside 3 and 6 (0x80 up).
GLOBALS = (0x80, 0x81, 0x82, 0x84, 0x85, 0x88, 0x89, 0x8a, 0x8b, 0x8e, 0x8f)


def decode_event(record):
    """Decode the gameplay-relevant opcodes a super timeline needs; None skips one."""
    op = record[0]
    if op == 0x01:  # velocity/acceleration; r[9] bit 0 adds, bits 1-4 keep vx, vy, ax, ay
        return dict(op="motion", ax=s16(record, 1), vx=s16(record, 3), vy=s16(record, 5),
                    ay=s16(record, 7), flags=record[9])
    if op == 0x02:  # event handler: slot 1 landing, 2 hit, 3 guard, 4 wall, 5 box against box
        return dict(op="handler", slot=record[1], action=u16(record, 2), offset=record[4])
    if op == 0x03:  # play sound r[2:4] of the running container's table (0x4132c8)
        return dict(op="sound", index=u16(record, 2))
    if op == 0x04:  # spawn an object at r[4] records in; r[12] is the owner's object slot, r[13] explicit z.
        # While that slot's object lives, a player's spawn jumps to r[5:7] + r[7] instead, if set (0x412ac0).
        return dict(op="spawn", flags=record[1], action=u16(record, 2), offset=record[4], x=s16(record, 8),
                    y=s16(record, 10), slot=record[12], z=record[13], busy=u16(record, 5), busyOffset=record[7])
    if op == 0x07:  # place the held opponent in a pose from the held-pose table
        return dict(op="hold", flags=record[1], pose=u16(record, 2), x=s16(record, 4), y=s16(record, 6))
    if op == 0x10:  # stock check (0x413500): with r[5] bit 0, stock <= min jumps to target + r[4] (NO SUPER) and
        # otherwise stock += add; without it (0x4135eb), stock >= min jumps (`atLeast`)
        return dict(op="stock", target=u16(record, 2), offset=record[4], min=record[6], add=s16(record, 7),
                    atLeast=not record[5] & 1)
    if op == 0x11:  # life check (0x413164): bit 0 of r[5] jumps at or below the value, otherwise at or above
        return dict(op="life", target=u16(record, 2), offset=record[4], below=bool(record[5] & 1),
                    value=u16(record, 6))
    if op == 0x14:  # apply a response to the held opponent at an offset
        return dict(op="apply", flags=record[1], response=u16(record, 2), x=s16(record, 4), y=s16(record, 6))
    if op == 0x15:  # life and power changes, in the source's 510-life units
        return dict(op="power", selfLife=s16(record, 2), selfPower=s16(record, 4),
                    otherLife=s16(record, 6), otherPower=s16(record, 8))
    if op == 0x17:  # six responses: stand, crouch, air, guard stand, guard crouch, guard air
        return dict(op="responses", ids=[u16(record, 1 + 2 * i) for i in range(6)])
    if op == 0x18:  # attack box: centre and half extents; r[12] damage
        return dict(op="box", slot=record[9], x=s16(record, 1), y=s16(record, 3), w=s16(record, 5),
                    h=s16(record, 7), kind=record[10], damage=record[12])
    if op == 0x20:  # branch to r[6] at offset r[8] when rand() % (r[1] + 1) > r[3]
        return dict(op="random", divisor=u16(record, 1) + 1, above=u16(record, 3),
                    action=u16(record, 6), offset=record[8])
    if op == 0x0b:  # call r[1:3] once; running out returns after the call (+0x85, 0x412625)
        return dict(op="call", action=u16(record, 1))
    if op == 0x16:  # input check (0x412da7): jump to r[2:4] + r[4] if condition r[7] holds (fails with r[1] bit 0)
        return dict(op="input", condition=record[7], negate=bool(record[1] & 1), action=u16(record, 2),
                    offset=record[4])
    if op == 0x1e:  # cancel window (0x413782, read at 0x41193a): r[1] bits 0-2 the mode (1 once the
        # box has connected, 2 always), bits 3-5 the type (0 levels r[2] to r[5], 1 only action r[3:5])
        return dict(op="window", mode=record[1] & 7, type=record[1] >> 3 & 7, min=record[2], max=record[5],
                    action=u16(record, 3))
    if op == 0x24:  # command check (0x413a50, 0x410a50): jump to r[1:3] + r[3] if the steps at r[5:15],
        # through the last marked 0x2000, matched within the last r[4] ticks
        steps = [u16(record, 5 + 2 * k) for k in range(5)]
        last = max((k for k, step in enumerate(steps) if step & 0x2000), default=-1)
        return dict(op="command", action=u16(record, 1), offset=record[3], window=record[4], steps=steps[:last + 1])
    # Op 0x1f jumps to r[1:3] + r[3] if its variable is ==, > or < r[9:11]. The match
    # evaluates player variables 0 (EX mode), 1 (a double jump or air dash), 2 (a finisher's
    # hit effect, ALEX's reflect), 3 (30 while KO'd or holding: Z-MEGA's drain stops at 1
    # life), 4 (Kiki's K' follow-up), 6 (an IORI cancel), 7 (DIDO's en300 probe), 8 (KAY's C
    # Stop, YINAN's dolls and beam, Yo's hit effects), 9 (100 from a jump's takeoff until landing or a double
    # jump: ZENKA's JUMP 2s take their 179% copies, PCs 58, 207, Zoma's JUMP 2 F and Chung's wall jump pass over
    # their window's close, PCs 136, 3943), 5 above 4 or 7 (each jump hit's count into its J atttack
    # 2, Ryuko's PCs 829–830) or for 0 (YINAN's EN3 Stones hold until her EN3 hits clear it, PCs 9456, 9106), 11
    # (10 runs ERUS's HP Charge off at the next one's Randon1, PCs 6844, 6848, 6873; 2 or 1 takes ZAKU's and
    # PAC-HELO's KO down and make hikari into their BR forms, PCs 535, 545, 569, 580), 12 (EX Fire 2), 13 (ERUS's
    # coins and hounds), 14 above 9 (ZAKU's and PAC-HELO's lose action into INAI, PCs 492, 499, past their
    # story stance's vanish, PC 28) or for 10 (ZENKA's and ALPHA's yowai forms, PCs 11, ..., which
    # their 開始時 yowai sets at global 1 = 1000, as VS's select screen leaves it; each other test
    # of 14 is for 100, which Black plays natively, PC 428) and 15 (a TEAM VS
    # winner's mark, which its Team VS Start tests, as SEAN's cc hit does) and globals 0 (10 sends a KO to make hikari), 1, 2 and 4 (below), 3 (0 takes each 開始時
    # BR, above 0 the ZA hits), 5 (MASA's and 3-TIMES's VS openings), 6 (the freeze), 8 and 9 (a TEAM
    # VS winner's life, 1P's and 2P's), 10 (10, as story's select screen leaves it, takes each
    # 開始時's and stage object's story path), 11 (10 or above 99 turns the stage's track off), 14
    # (200 stops it, which each 開始時 BR tests for 0) and 15 (100 once the round is over: the KO downs pass
    # over their life check, GIGI's DIVE comes up); other tests keep their fall-through path.
    # Below 0x40 its variable is the object's own ([esi + 0x131], 0x4137d9). r[5] & 3 sets (1) or adds to (2)
    # any variable before its check (`pre`, 0x4138df–0x413962): YINAN's Fist S counts its passes in its variable
    # 0 (PCs 6304, 6315–6317, 6327), as p90 does (PCs 5294–5328); ASTROMAN's SP GARDs add 10 to player variable 0
    # for each guard (PCs 3092, 3112, 3135), which super P start's tests take into SUPER P LV1–4 (PCs 3052–3055);
    # ALPHA's NEW EN3 Fire clears the freeze (PC 6095) and SWW's rambu AIR and DRAGON hits variable 4 (PC 1722,
    # ...), checks that never pass. With r[5] bit 0x80 the operand comes from r[6] instead
    # (0x413813–0x4138cf): 0xc7 is the round (0x470044), which each 開始時 sets its variable 1 to and tests for 1
    # (Ryuko's PCs 290, 305), and 0xc0 the object's own x ([esi + 8] >> 16), which YINAN's Flash Att tests
    # against the stage's ends (PCs 5785–5786) and each HUD face's object against 320 (Ryuko's PC 733;
    # ANMC P's in global 7, PC 738, as Giant's and G Suneo's).
    if op == 0x1f and (record[4] >> 6 == 0 or record[4] == 0x87) and record[5] & 0x80 and record[6] in (0xc0, 0xc7) \
            and record[5] & 3 == 1 and record[5] & 0xc:
        source = dict(round=True) if record[6] == 0xc7 else dict(x=True)
        return dict(test_event(record), pre=dict(value=0, add=False, **source))
    if op == 0x1f and (record[4] >> 6 == 0 or record[4] >> 6 < 3 and record[5] & 0xc) and not record[5] & 0x80 \
            and (record[5] & 3) in (1, 2):
        pre = dict(value=s16(record, 7), add=record[5] & 3 == 2)
        return dict(test_event(record), pre=pre) if record[5] & 0xc else dict(op="local", index=record[4], **pre)
    if op == 0x1f and record[4] >> 6 == 0 and not record[5] & 0x80 and record[5] & 0xc and not record[5] & 3:
        return test_event(record)
    if op == 0x1f and record[5] & 0xc and not record[5] & 3 and record[4] in (0x40, 0x41, 0x42, 0x43, 0x44, 0x46,
                                                                              0x47, 0x48, 0x49, 0x4b, 0x4c, 0x4d, 0x4f,
                                                                              0x83, 0x86,
                                                                              *GLOBALS) \
            or op == 0x1f and record[4] == 0x4e and (record[5] == 8 or record[5] == 4 and s16(record, 9) == 10) \
            or op == 0x1f and record[4] == 0x45 and record[5] in (4, 8):
        return test_event(record)
    # Global r[4] & 0x3f = (1) or += (2) r[7:9], clamped to ±30000 (0x4138f0): 0 (at 10 a KO enters make hikari),
    # 1, 2 and 4 (the screens and story demos set them for the battle after: ZENKA's and ALPHA's 開始時 take yowai
    # at 1 = 1000, PCs 443, 442, and ZAKU's BR its round by 4, PCs 316–319), 5 (in VS, 12, 13, 14 or 15 from the
    # SP BGM actions of Boss Base, ZM Office, ZM Office T2 and BR Boss Base), 8 and 9 (the Team VS objects' life
    # levels, which Skill4 clears), 10 (ALPHA's KO Boss), 11 (MASA's and 3-TIMES's 開始時 set 10, their OPs 100),
    # 14 (SIN's, KAY's and DIDO's supers hold 200, then clear it) and 15 (each VS CHARGE clears it every tick until
    # the round is over, then holds 100; KATE's EN slash hits add 20).
    if op == 0x1f and record[4] in GLOBALS and record[5] in (1, 2):
        return dict(op="global", index=record[4] & 0x3f, value=s16(record, 7),
                    **({"add": True} if record[5] == 2 else {}))
    if op == 0x1f and record[4] == 0x86 and record[5] in (1, 2):  # global 6 (0x4456bc) = (1) or += (2) r[7:9], the freeze
        return dict(op="freeze", add=s16(record, 7), **({"set": True} if record[5] == 1 else {}))
    if op == 0x1f and record[4] >> 6 == 1 and record[5] == 1:  # player variable r[4] & 0x3f = r[7:9]
        return dict(op="variable", index=record[4] & 0x3f, value=s16(record, 7))
    if op == 0x1f and record[4] >> 6 == 1 and record[5] == 2:  # player variable r[4] & 0x3f += r[7:9]
        return dict(op="add", index=record[4] & 0x3f, value=s16(record, 7))
    if op == 0x1a:  # hit-stop ticks for the object itself and the opponent
        return dict(op="stop", self=record[1], other=record[2])
    if op == 0x23:  # colour (0x413a07): blit mode, signed r, g, b palette offsets, r[5] fade in mode 4
        return color_state(record)
    if op == 0x25:  # afterimage (0x413a9a): r[3] images every r[4] + 1 ticks; zero in either turns it off
        return trail_state(record)
    if op == 0x0e:  # screen effects (0x4132fa): a colour fader, then the x and y shake
        def axis(i):  # r[9:12], r[12:15]: type, amplitude, frames
            return dict(type=record[i], amplitude=record[i + 1], frames=record[i + 2]) if record[i] else None
        # r[1] type, r[2:6] target r, g, b, fade, r[6:8] ticks; r[8] picks the faders.
        fader = dict(type=record[1], r=s8(record, 2), g=s8(record, 3), b=s8(record, 4), fade=s8(record, 5),
                     ticks=u16(record, 6), flags=record[8]) if record[1] and record[8] else None
        x, y = axis(9), axis(12)
        return dict(op="screen", fader=fader, x=x, y=y) if fader or x or y else None
    return None


def test_event(record):
    return dict(op="test", selector=record[4], compare=record[5] >> 2 & 3, value=s16(record, 9),
                action=u16(record, 1), offset=record[3])


def loops(p, index, offset=0):
    """Whether an action never runs out: it ends jumping back into itself, or from `offset` reaches a
    0-tick display, which holds (ERUS's ---EX Rber--- + 2, PC 3611)."""
    a = p.action(index)
    for pc in range(a.start + offset, a.end):
        if p.records[pc][0] == 0x0a:
            break
        if p.records[pc][0] == 0x0c and display_record(p, pc)["duration"] == 0:
            return True
    record = p.records[a.end - 1]
    return record[0] == 0x0a and u16(record, 1) == index


def calls(p, index, offset=0):
    """Whether an action makes a call of its own from `offset`, taking the one call record (+0x7c,
    0x4129a9), so that its run-out ends the action (0x4126de)."""
    a = p.action(index)
    return any(r[0] == 0x09 and r[1] and u16(r, 2) for r in p.records[a.start + offset:a.end])


# The events a display carries: those its clip or timeline runs just before it.
POSE_EVENTS = ("sound", "spawn", "screen", "trail", "variable", "add", "window")


def color_state(record):
    return dict(op="color", mode=record[1], r=s8(record, 2), g=s8(record, 3), b=s8(record, 4),
                fade=s8(record, 5) if record[1] == 4 else 0)


def trail_state(record):
    """r[5] blit mode; r[6] picks each image's colour (0x40ce8e): 0 the object's, 1 r[7:11], 2 a blend."""
    return dict(op="trail", count=record[3], interval=record[4], mode=record[5], tint=record[6],
                r=s8(record, 7), g=s8(record, 8), b=s8(record, 9), fade=s8(record, 10))


def body_boxes(bodies, record):
    """Apply op 0x19 (0x412d63): slot r[9] holds the box until a zero size clears it.

    The hit test (0x40f1b8) reads every slot whose kind r[10] has bit 1 or 2 set;
    r[11] is the percentage of a hit's damage the body takes (0x40f010).
    Only an action change through 0x410cf0 clears the slots; calls and jumps keep
    them. `bodies` is None until the walk sets a slot, so a called action's
    frames can inherit its caller's boxes.
    """
    bodies = dict(bodies or {})
    if s16(record, 5) and s16(record, 7):
        bodies[record[9]] = dict(x=s16(record, 1), y=s16(record, 3), w=s16(record, 5),
                                 h=s16(record, 7), kind=record[10], taken=record[11])
    else:
        bodies.pop(record[9], None)
    return bodies


def with_body(frame, bodies):
    return frame if bodies is None else dict(frame, body=[bodies[k] for k in sorted(bodies)])


def calls_displays(p, record):
    """Whether flatten inlines this op 0x09 or 0x0b call: every op 0x09, and an
    op 0x0b into an action with displays."""
    if record[0] == 0x09:
        return True
    called = p.action(u16(record, 1)) if u16(record, 1) else None
    return called is not None and any(p.records[pc][0] == 0x0c for pc in range(called.start, called.end))


def flatten(p, c, index, played=(), offset=0, reactions=(), endless=()):
    """Linearize one action for playback by the match.

    Inlines op 0x09 calls with their repeat counts, entering and repeating at
    the action's r[4] (0x4129a9, 0x4126ae), and follows op 0x0a jumps. A
    jump back to an executed PC marks a loop; a jump from a super into a basic
    action (below 250), into an action the match plays as its own clip
    (`played`) or from a move into one of the player's `reactions` ends the
    timeline with `next`. Conditions (0x10, 0x11, 0x16,
    0x1f, 0x20) are exported or skipped, never evaluated: their fall-through
    path is the super's normal path, and the match takes an op 0x16, 0x1f or
    0x20 branch by switching to its target's own timeline. An op 0x0b call
    into an action with displays runs once from its r[3] (0x412a2f) and returns
    after it (0x412625); one into an action without stays an event, whose
    records the match runs at once. `offset` starts at a branch's jump target; one past the action's
    end runs out at once (0x4125ea). An `endless` action's call of its own pass repeats the
    pass for good, so the pass is its timeline's top level, checks and all, and a branch into
    it returns into the next pass.
    Like a clip's, each display also carries the op 0x03, 0x04, 0x0e, 0x1f and
    0x25 events run just before it, for reactions drawn from their timelines.
    """
    frames, events, bodies, pending = [], [], {}, []
    # Forward skips within a call yet to reach their target: (event index, action, target PC, depth).
    skips = []
    # Each record this pass of a call has reached: its tick, and the events already at that tick.
    marks = {}
    # Tests jumping out of a call, yet to reach where its pass runs out: (event index, depth).
    returns = []
    # A jump keeps the body boxes (only 0x410cf0 clears them), so a branch into
    # its own action, as Zoma's run loops, starts with those its earlier records set,
    # up to a test jumping forward into it: ZENKA's yowai stand passes over its last box (PC 12).
    start, end = p.action(index).start, p.action(index).end
    test = next((pc for pc in range(start, min(start + offset, end)) if (e := decode_event(p.records[pc]))
                 and e["op"] == "test" and (e["action"], e["offset"]) == (index, offset)), start + offset - 1)
    for pc in range(start, min(test + 1, end)):
        if p.records[pc][0] == 0x19:
            bodies = body_boxes(bodies, p.records[pc])
        elif p.records[pc][0] in (0x07, 0x14):
            bodies = {}
    t, pc, stack, seen, seen_events, seen_pending = 0, p.action(index).start + offset, [], {}, {}, {}
    action = index
    # The player variables this path has set (op 0x1f r[5] = 1).
    known = {}
    result = dict(loop=-1, end="end", next=None)
    for _ in range(20000):
        a = p.action(action)
        for mark in [m for m in skips if m[1:] == (action, pc, len(stack))]:
            # Reached within its tick, the skip passes over the events since.
            events[mark[0]]["skip"] = len(events) - mark[0] - 1
            skips.remove(mark)
        if pc >= a.end and not stack and action in endless:
            # Running out of the pass returns into the next.
            pc = a.start + next(r[4] for r in p.records[a.start:a.end] if r[0] == 0x09 and u16(r, 2) == action)
            if pc in seen:
                result.update(loop=seen[pc], loopEvent=seen_events[pc], end="loop")
                break
            continue
        if pc >= a.end:
            if not stack:
                break
            for mark in [m for m in returns if m[1] == len(stack)]:
                events[mark[0]]["resume"] = dict(
                    t=t, skip=next((k for k, e in enumerate(reversed(events)) if e["t"] < t), len(events)))
                returns.remove(mark)
            ret, called, remaining, caller, entry = stack[-1]
            if remaining > 1:
                stack[-1] = (ret, called, remaining - 1, caller, entry)
                marks = {k: v for k, v in marks.items() if k[0] < len(stack)}
                # Re-entered from +0x7d (0x4126ae), even after a jump left it.
                action, pc = called, p.action(called).start + entry
            else:
                stack.pop()
                pc, action = ret, caller
            continue
        record = p.records[pc]
        op = record[0]
        if not stack and pc not in seen:
            seen[pc], seen_events[pc], seen_pending[pc] = len(frames), len(events), len(pending)
        if stack:
            marks[len(stack), pc] = (t, next((k for k, e in enumerate(reversed(events)) if e["t"] < t), len(events)))
        # Ops 0x07 and 0x14 clear the holder's boxes and bodies (0x40e550) as an action change
        # does, until op 0x19 sets them again. ponytail: they run only once a contact has set
        # +0xdef9 and only for a player, which every holder here is.
        if op in (0x07, 0x14):
            bodies = {}
        if op == 0x0c:
            skips = []
            frame = display_record(p, pc)
            image = c.images[frame["image"]]
            frame = with_body(dict(frame, width=image.width, height=image.height, t=t), bodies)
            frames.append(dict(frame, events=pending) if pending else frame)
            pending = []
            if frame["duration"] == 0:
                result["end"] = "hold"
                break
            t += frame["duration"]
        elif op == 0x09 and not stack and u16(record, 2) == action and action in endless:
            pc = a.start + record[4]
            continue
        elif op in (0x09, 0x0b) and calls_displays(p, record):
            count, called, entry = (record[1], u16(record, 2), record[4]) if op == 0x09 else (1, u16(record, 1), record[3])
            if count:
                stack.append((pc + 1, called, count, action, entry))
                marks = {k: v for k, v in marks.items() if k[0] < len(stack)}
                action, pc = called, p.action(called).start + entry
                continue
        elif op == 0x0a and u16(record, 1):
            target = u16(record, 1)
            dest = p.action(target).start + record[3]
            if not stack and dest in seen:
                # The loop's first frame, and its first record's event.
                loop, first, before = seen[dest], seen_events[dest], seen_pending[dest]
                # Events pending from before the loop ride its first display
                # once, as KAY's voice (PC 589) does WIN RP's (58, PC 598):
                # the loop then replays a copy without them.
                if before and loop < len(frames):
                    span = t - frames[loop]["t"]
                    copies = [dict(frame, t=frame["t"] + span) for frame in frames[loop:]]
                    copies[0].pop("events")
                    if rest := frames[loop]["events"][before:]:
                        copies[0]["events"] = rest
                    loop, first = len(frames), len(events)
                    events += [dict(e, t=e["t"] + span) for e in events[seen_events[dest]:]]
                    frames += copies
                result.update(loop=loop, loopEvent=first, end="loop")
                break
            if target < 250 <= index or target in played or target in reactions and index not in reactions:
                result.update(end="jump", next=target, offset=record[3])
                break
            action, pc = target, dest
            continue
        elif op == 0x05 and stack:
            # A player's runs its action out (0x412625), returning from the
            # call: AYA's Rocket Hit2 att1 and att2 (294, 295), which Rocket
            # Hit2 calls 18 times (PCs 4097–4132), end each burst with one
            # (PCs 4194, 4239). ponytail: another object's deletes it, but no
            # exported object's calls reach one.
            pc = a.end
            continue
        elif op == 0x05:
            # It ends a player's action and deletes any other object (0x412617).
            result["end"] = "delete"
            break
        elif op == 0x19:
            bodies = body_boxes(bodies, record)
        elif op == 0x1f and stack and record[4] >> 6 == 1 and not record[5] & 0x83 and record[4] & 0x3f in known \
                and u16(record, 1) not in {action, *(s[1] for s in stack)} and not loops(p, u16(record, 1), record[3]):
            # A check in a call of a player variable this path set, jumping out of the call into an
            # action that runs out, takes its jump inside the call, whose end then repeats or returns
            # from it (0x412617): Chung's Change EX sets variable 0 to 100 (PCs 364, 366), so each Demo
            # stand it calls plays Demo stand EX (PC 259). Set-up clears the variables (0x4121cc), so
            # the other paths' fall-through stands. ponytail: it assumes no object sets the variable
            # meanwhile, as REAR's 246 does his 7 (PC 3614) for a skip the match takes (below).
            value, against = known[record[4] & 0x3f], s16(record, 9)
            if (value == against, value > against, value < against)[(record[5] >> 2 & 3) - 1]:
                action, pc = u16(record, 1), p.action(u16(record, 1)).start + record[3]
                continue
        else:
            if op == 0x1f and record[4] >> 6 == 1 and record[5] & 3:
                if record[5] == 1:
                    known[record[4] & 0x3f] = s16(record, 7)
                else:
                    known.pop(record[4] & 0x3f, None)
            event = audible(c, decode_event(record))
            # A call's op 0x16 and 0x24 checks branch as its caller's do where their target's
            # run-out finds no call to return into and ends the action (0x4126de): in the caller's
            # last call, whose return runs the caller out (0x4125ea), as GIGI's Ranbu start calls
            # Ranbu start Fin (297) last (PC 4603), whose checks (PCs 4693–4697) take ↑ or ↓; and
            # into an action making calls of its own (`calls`), as SWW's RSK RP1 (215), which
            # Ryuseiken start calls five times (PC 3074), checks RSK add's command (PCs 3095,
            # 3103), whose calls (PCs 3118–3119) end it. No other sits in a call. Its op 0x1f tests return into the call (`called`, `rewind`, `resume`, below), and one of
            # a player variable that jumps out of the call into an action looping back into itself
            # branches for good, never running out into the call (0x4125ea):
            # KATE's air fire tests variable 8 in each of its 60 hovers (PCs 3179–3180), and its
            # drops loop until landing enters their handler (0x410d50), which ends the call (+0x7c).
            # A 0-tick hold never runs out either: ERUS's Cerb2 calls 235 + 12 fifteen times (PC
            # 3419), each testing variable 13 into ---EX Rber--- + 2's run (PC 3422).
            # A test into its own next record falls through there either way: each JUMP 2's of variable 9
            # (Ryuko's PC 120) but ZENKA's, Zoma's JUMP 2 F and Chung's wall jump.
            if event and event["op"] == "test" and event["action"] == action and a.start + event["offset"] == pc + 1:
                event = None
            if stack and op == 0x1f and record[5] & 0xc and not record[5] & 3 and record[4] >> 6 == 1 and loops(
                    p, u16(record, 1), record[3]) and u16(record, 1) not in {action, *(s[1] for s in stack)}:
                event = test_event(record)
            # A skip from a called action's last record past its end returns
            # from the call, as running out does (0x4125ea): YINAN's FB M,
            # which FB Loop calls into its freeze wait (PC 8074).
            elif event and stack and event["op"] == "test" and event["action"] == action and (
                    pc == p.action(action).end - 1 <= p.action(action).start + event["offset"]):
                event = None
            # A test that skips forward within the called action passes over
            # the events up to its target, when it reaches it within the tick
            # (`skip`), or rejoins the fall-through as its rolls do (below):
            # ALPHA's No super rp skips its power while variable 12 is 0 (PC
            # 4475), and his HP 2 its drain while global 3 is below 40 (PC 1220).
            elif event and stack and event["op"] == "test" and event["action"] == action and (
                    p.action(action).start + event["offset"] > pc):
                event = dict(event, called=True)
            # One that jumps back within the called action keeps the call (0x4125ea) and replays it
            # from there (`rewind`: the target's tick, and the events already at it): Beam Obj 0.5
            # waits out the freeze in each of its calls (YINAN's PC 8215).
            elif event and stack and event["op"] == "test" and event["action"] == action and (
                    len(stack), p.action(action).start + event["offset"]) in marks:
                at, skip = marks[len(stack), p.action(action).start + event["offset"]]
                # One into its own tick holds there (KATE's PC 4287), from its first event.
                assert at < t or not skip, f"rewind into its own tick past events at PC {pc}"
                event = dict(event, rewind=dict(t=at, skip=skip))
            # Any other keeps the call too: its target's run-out returns into it (0x4125ea), where
            # this pass runs out (`resume`, set there). MASA's #Fly Missile waits out the freeze
            # in Skill6 (261, PC 3419), which runs out into the call's next pass. An op 0x11 alike:
            # SOU's DEMO stand checks his life into DEMO stand 3 (31, PC 308).
            elif event and stack and event["op"] in ("test", "life"):
                returns.append((len(events), len(stack)))
            elif event and stack and event["op"] in ("input", "command") and not (
                    event["op"] == "command" and len(stack) == 1 and stack[0][2] == 1
                    and stack[0][0] >= p.action(stack[0][3]).end or calls(p, event["action"], event["offset"])):
                sys.exit(f"Action {index}'s check in a call at PC {pc} would return into it; refusing to export.")
            # Its rolls jump within the called action, rejoining the
            # fall-through at its next display (flatten_queue checks): Giant's
            # super base ball picks a ball (PC 5358).
            if event and stack and event["op"] == "random":
                event = dict(event, called=True)
            if event:
                events.append(dict(event, t=t))
                if event.get("called") and event["op"] == "test":
                    skips.append((len(events) - 1, action, p.action(action).start + event["offset"], len(stack)))
            if event and event["op"] in POSE_EVENTS:
                pending.append(event)
        pc += 1
    else:
        sys.exit(f"Action {index} did not finish flattening; refusing to export.")
    if returns:
        sys.exit(f"Action {index}'s test in a call at {events[returns[0][0]]['t']} never returns; refusing to export.")
    return dict(result, frames=frames, events=events)


def player_tables(data, c, p, image_ids):
    """The tables the loader reads after a player's images (0x403b64), adding the images they show."""
    # The command table it reads into player +0x4da2: the entry count, then
    # entries of 82 bytes, each a name, the window of input-history ticks
    # (+0x20), the actions entered airborne, near, far and crouching
    # (+0x22–0x28) and ten u16 steps (+0x2a), kept through the last marked 0x2000,
    # then a u16 for each step (+0x3e), which a typed step (bits 14–15) reads:
    # ZIRO's TWIN SHOT turns the stick once (0x41062a).
    count = struct.unpack_from("<I", data, c.common_end)[0]
    if not 0 < count < 64:
        sys.exit("Unexpected command table layout; refusing to export.")
    commands = []
    for i in range(count):
        entry = c.common_end + 4 + 82 * i
        window, air, near, far, crouch, *steps = struct.unpack_from("<15H", data, entry + 0x20)
        params = struct.unpack_from("<10H", data, entry + 0x3e)
        last = max((k for k, step in enumerate(steps) if step & 0x2000), default=-1)
        typed = any(step & 0xc000 for step in steps[:last + 1])
        commands.append(dict(name=data[entry:entry + 0x20].split(b"\0")[0].decode("cp932").strip(),
                             window=window, air=air, near=near, far=far, crouch=crouch, steps=steps[:last + 1],
                             **({"params": params[:last + 1]} if typed else {})))
    # The response table after it (player +0x6daa), as many entries as its count
    # says (0x403b87): 83 in most players, 84 in ANMC P's.
    response_offset = c.common_end + 4 + count * 82 + 4
    response_count = struct.unpack_from("<I", data, response_offset - 4)[0]
    if not 83 <= response_count <= 0x320 // 4:
        sys.exit("Unexpected response table layout; refusing to export.")
    # Op 0x07 replaces a held fighter's display with an entry of this 15 x 6-byte
    # table (image, dx, dy), read by the engine into player offset 0x70ca.
    held_offset = response_offset + response_count * 4 + 4
    if struct.unpack_from("<I", data, held_offset - 4)[0] != 15:
        sys.exit("Unexpected held-pose table layout; refusing to export.")
    held = []
    for i in range(15):
        packed, dx, dy = struct.unpack_from("<Hhh", data, held_offset + i * 6)
        image = c.images[packed & 8191]
        held.append(dict(image=packed & 8191, dx=dx, dy=dy, width=image.width, height=image.height))
        if packed & 8191:
            image_ids.add(packed & 8191)
    # Each response entry: the victim action for that response id, then the
    # hit-effect action 0x40f567 spawns.
    responses = [u16(data, response_offset + 4 * i) for i in range(response_count)]
    response_effects = [u16(data, response_offset + 4 * i + 2) for i in range(response_count)]
    # The CPU table 10 bytes after the held-pose table: 100 entries of 111 bytes
    # (name, +0x20 flags, +0x21 probability, +0x22/+0x24 distance, ten 7-byte
    # steps at +0x2a), played by the CPU routine at 0x411270. Keep entries up to
    # the last used one; the engine still rolls for every slot.
    cpu_offset = held_offset + 15 * 6 + 10
    if data[cpu_offset:cpu_offset + 6] != "登録1\0".encode("cp932"):
        sys.exit("Unexpected CPU table layout; refusing to export.")
    cpu = []
    for i in range(100):
        entry = cpu_offset + 111 * i
        steps = []
        for k in range(10):
            direction, command, duration = struct.unpack_from("<HHH", data, entry + 0x2a + 7 * k)
            if not direction & 0x2000:
                break
            steps.append(dict(direction=direction & 15, command=command, duration=duration))
        cpu.append(dict(flags=data[entry + 0x20], probability=data[entry + 0x21],
                        min=u16(data, entry + 0x22), max=u16(data, entry + 0x24), steps=steps))
    while cpu and not cpu[-1]["probability"]:
        cpu.pop()
    # The loader reads the CPU block, then 0x74b bytes into player +0x757a
    # (0x403c0b). Its s16 at +0x7ca3 splits a command's near and far actions
    # (0x41080e), in source pixels, and the u16 at +0x7caa is the life. A
    # guard takes the striker's +0x7ca5 percent (0x40f6be), a loss at
    # desperation the loser's +0x7ca7 (0x40e7fe), and a hit loses the
    # striker's +0x7ca8 percent per hit the victim has taken (0x40f795). Round 1
    # sets the power per stock from its u32 at +0x7cae and the stock cap from
    # +0x7cb2 (0x411f50–0x411f64), which 0x40e6f0 fills to.
    block = cpu_offset - 10 + 0x2b66 - 0x757a
    near = struct.unpack_from("<h", data, block + 0x7ca3)[0]
    life = u16(data, block + 0x7caa)
    chip, scale, decay = data[block + 0x7ca5], data[block + 0x7ca7], data[block + 0x7ca8]
    per_stock, stocks = struct.unpack_from("<II", data, block + 0x7cae)
    # The select screen runs the default-action table's word 21 (+0x75a4,
    # 0x407a2a) while the player's cell is hovered: キャラセレフェイス. A
    # fighter's set-up enters its word 17 (+0x759c, 0x412180): 開始時. Up
    # enters word 3 (+0x7580), with forward word 4 and with back word 5
    # (0x4110f0); forward alone enters word 1 (+0x757c) and back word 2
    # (0x4111b3–0x411209). Airborne, return to neutral enters word 6
    # (+0x7586, 0x411a80): the fall.
    return dict(held=held, responses=responses, response_effects=response_effects, cpu=cpu,
                commands=dict(near=near, entries=commands), life=life, chip=chip, scale=scale, decay=decay, perStock=per_stock, stocks=stocks,
                scenario=scenario(data, block + 0x7cc9),
                selectFace=u16(data, block + 0x75a4), start=u16(data, block + 0x759c),
                faceHelper=face_helper(p, u16(data, block + 0x75a6)),
                charge=vs_charge(p, u16(data, block + 0x759c)),
                jumps=[u16(data, block + 0x7580 + 2 * k) for k in range(3)],
                walks=[u16(data, block + 0x757c + 2 * k) for k in range(2)], fall=u16(data, block + 0x7586))


def scenario(data, at):
    """A player's story (PLAYER +0x7cc9, read from the story's player, 0x406a3d): 100 steps of 206
    bytes, run by 0x4069b0 by the type in byte 0's low nibble. 1, a battle (0x406aa3): its stage (+1,
    1-based), the rounds to win (+2, 0x470048), the life a round restores (+4, %), flags (+5: bit 0
    a loss opens the continue screen, bit 1 keeps the wins from the battle before), the time in
    seconds (+6, 0 for none), the 1P's x (+8), its letterings (+0xc: bit 0 ROUND n, bit 1 FIGHT,
    bit 2 the camera follows the mean of every player), the points player 1 scores at a
    time-up with more life than the 1P (+0x11; +0x10 picks player 1, 0x40908f), and who
    (+0x12: 0 the striker, n player n - 1) scores what (+0x13) when the 1P is KO'd; then
    seven slots of 26 bytes, players 1-7, each a dword of flags (bit 0 player +0xdf0d, bits
    1-2 how it enters, bits 7-8 who a KO helps, bit 9 an ally), the player (+4, 1-based), its
    CPU level (+5), whom it fights (+6, a bit per player), its x (+7), the seconds before it
    enters (+0xb, plus rand % +0xc), whose life (+0xd, below +0xe) brings it in, the points a
    KO of it gives (+0xf) to whom (+0x12), the life and power that KO gives (+0x10, +0x11),
    and the points the 1P scores at a time-up with more life than it (+0x14; +0x13 picks the
    1P, 0x4090d3). 2, a demo (+1), 3, a jump (+5) on a condition (+1, against +2), 4, the end;
    0 ends the story too. Trailing empty steps are left out."""
    steps = []
    for k in range(100):
        s = data[at + 206 * k:at + 206 * (k + 1)]
        kind = s[0] & 15
        # The carried life (+3) and a slot's KO fate (bits 5-6, 0x40e9c8), which deletes or
        # moves it, are 0 in every story; the other bytes are unused.
        unused = (s[0] >> 4, s[3], s[7], *s[0xa:0xc], *s[0xd:0x11], *s[0x14:0x18])
        if kind > 4 or kind == 1 and any(unused):
            sys.exit(f"Story step {k} uses an unknown field; refusing to export.")
        if kind == 2:
            if s[1] and s[1] not in STORY_DEMOS:
                sys.exit(f"Story step {k} plays demo {s[1]}, which isn't exported; refusing to export.")
            steps.append(dict(type=2, demo=s[1]))
        elif kind == 3:
            steps.append(dict(type=3, condition=s[1], value=s[2], offset=s8(s, 5)))
        elif kind != 1:
            steps.append(dict(type=kind))
            continue
        else:
            slots = []
            for i in range(7):
                slot = s[0x18 + 26 * i:0x18 + 26 * (i + 1)]
                flags = struct.unpack_from("<I", slot)[0]
                if slot[4] and (flags & 0x60 or any((*slot[9:0xb], slot[0x13], *slot[0x15:]))):
                    sys.exit(f"Story step {k} slot {i} uses an unknown field; refusing to export.")
                slots.append(dict(flags=flags, player=slot[4] - 1, level=slot[5], enemies=slot[6], x=u16(slot, 7),
                                  delay=slot[0xb], random=slot[0xc], watch=slot[0xd], below=slot[0xe],
                                  points=slot[0xf], life=s8(slot, 0x10), power=s8(slot, 0x11), scorer=slot[0x12],
                                  timeUp=slot[0x14]) if slot[4] else None)
            steps.append(dict(type=1, stage=s[1], rounds=s[2], recover=s[4], flags=s[5], time=u16(s, 6),
                              x=u16(s, 8), letterings=s[0xc], timeUp=s[0x11], koScorer=s[0x12], koPoints=s[0x13],
                              slots=slots))
    while steps and not steps[-1]["type"]:
        steps.pop()
    return steps


def audible(c, event):
    """The event, or None for a sound past the container's: the loader sizes the table to their count
    (0x403846), so ZAKU's DEMO air's cue of his 62 of 23 (PC 271) reads beyond it. Authored: none plays."""
    return None if event and event["op"] == "sound" and event["index"] >= len(c.sounds) else event


def jump_target(record):
    """The (action, offset) an op 0x09, 0x0a, 0x0b, 0x16, 0x1f, 0x20 or 0x24 may enter, decoded or not."""
    event = decode_event(record) or {}
    if record[0] in (0x16, 0x20, 0x24) or event.get("op") == "test":
        return event.get("action"), event.get("offset")
    if record[0] == 0x09:
        return u16(record, 2), record[4]
    return (u16(record, 1), record[3]) if record[0] in (0x0a, 0x0b, 0x1f) else None


def face_helper(p, face):
    """The object a player's HUD face (+0x75a6) spawns just in front of it (op 0x04 flags 1), as
    [action, offset], or none: TRAINING's spawns only its display."""
    action = p.action(face)
    return next(([u16(r, 2), r[4]] for r in p.records[action.start:action.end] if r[0] == 0x04 and r[1] & 3 == 1), [])


def vs_charge(p, start):
    """VS CHARGE, which a player's OP super Charge, spawned by its 開始時 to follow it (op 0x04 flags
    0x24, Ryuko's PCs 320–321), enters at once in VS single: its first record tests global 3 above
    40 into it (PC 417). TRAINING has none, and his 開始時 spawns VS CHANGE that way (PC 234)."""
    charge = next((a for a in map(p.action, range(len(p.actions) - 1)) if a.name.lower() == "op super charge"), None)
    if not charge:
        start = p.action(start)
        return next(u16(r, 2) for r in p.records[start.start:start.end] if r[0] == 0x04 and r[1] == 0x24)
    test = decode_event(p.records[charge.start + 1])
    assert test["op"] == "test" and test["selector"] == 131 and test["value"] == 40, test
    return test["action"]


def select_program(p, face, image_ids):
    """The raw records the select screen runs for a player (select.ts): its select
    face and every action that spawns, jumps to or tests into, by action, adding the
    images they show."""
    actions, todo = {}, [face]
    while todo:
        index = todo.pop()
        if not index or index in actions:
            continue
        action = p.action(index)
        actions[index] = [list(r) for r in p.records[action.start:action.end]]
        for pc in range(action.start, action.end):
            record = p.records[pc]
            if record[0] == 0x0c:
                image = display_record(p, pc)["image"]
                if image not in (0, 8191):
                    image_ids.add(image)
            elif record[0] == 0x04:
                todo.append(u16(record, 2))
            elif record[0] == 0x0a or record[0] == 0x1f and record[5] & 0xc:
                todo.append(u16(record, 1))
    return dict(face=face, actions={str(i): records for i, records in sorted(actions.items())})


def pose_clips(p, c, actions, image_ids, yowai=False):
    """Each named action's displays, with their body boxes, colour and events.

    `actions` maps a name to a source action, or to (action, offset) to start
    mid-action. A display after an op 0x23 carries the colour state it sets,
    and the op 0x03, 0x04, 0x0e, 0x1f and 0x25 events of the records just before it.
    `yowai` takes the tests of variable 14 for 10 forward within the action.
    """
    clips = {}
    for name, index in actions.items():
        index, offset = index if isinstance(index, tuple) else (index, 0)
        action = p.action(index)
        frames, bodies, color, events = [], None, None, []
        pc = action.start - 1
        while (pc := pc + 1) < action.end:
            # An op 0x0a forward within the action skips the records between:
            # ANMC P's WIN (PC 579) passes the sound its roll plays instead.
            if p.records[pc][0] == 0x0a and u16(p.records[pc], 1) == index and pc < action.start + p.records[pc][3]:
                pc = action.start + p.records[pc][3] - 1
            elif yowai and (event := decode_event(p.records[pc])) and event["op"] == "test" and (
                    event["selector"], event["compare"], event["value"]) == (0x4e, 1, 10) and \
                    event["action"] == index and pc < action.start + event["offset"]:
                pc = action.start + event["offset"] - 1
            # One back ends it, unless the action jumps past it: SHIN-Z's 勝ち
            # loops from PC 698 (PC 701) before a display nothing reaches (PC
            # 703), where each Black's test of variable 14 jumps past its loop.
            elif p.records[pc][0] == 0x0a and u16(p.records[pc], 1) == index and not any(
                    target and target[0] == index and action.start + target[1] > pc
                    for target in map(jump_target, p.records[action.start:action.end])):
                break
            # An action end runs the action out (0x412617): ZIRO's walks and
            # YINAN's crouches end there, before the EX forms their tests of
            # variable 0 jump to (PCs 38, 54, 494, 502, 511), and ZENKA's J
            # LEND before its yowai copy (PC 193). The idle keeps every
            # display, whose images its interpreter shows wherever it jumps.
            elif p.records[pc][0] in (0x05, 0x29) and pc >= action.start + offset and name != "idle":
                break
            elif p.records[pc][0] == 0x19:
                bodies = body_boxes(bodies, p.records[pc])
            elif p.records[pc][0] == 0x23 and pc >= action.start + offset:
                color = {k: v for k, v in color_state(p.records[pc]).items() if k != "op"}
            # The idle also carries its op 0x15, which the match runs at the
            # display's age: TRAINING's (PC 24).
            elif (p.records[pc][0] in (0x03, 0x04, 0x0e, 0x1e, 0x1f, 0x25) or p.records[pc][0] == 0x15
                  and name == "idle") and pc >= action.start + offset:
                event = audible(c, decode_event(p.records[pc]))
                if event and (event["op"] in POSE_EVENTS or event["op"] == "power"):
                    events.append(event)
            elif p.records[pc][0] == 12 and pc >= action.start + offset:
                frame = display_record(p, pc)
                image = c.images[frame["image"]]
                frame = with_body(dict(frame, width=image.width, height=image.height), bodies)
                frame = dict(frame, color=color) if color else frame
                frames.append(dict(frame, events=events) if events else frame)
                events = []
                image_ids.add(frame["image"])
                # A zero-length display waits (0x412800), holding until the
                # action changes: YINAN's crouch at PC 504.
                if not frame["duration"] and name != "idle":
                    break
        clips[name] = frames
    return clips


def flatten_queue(p, c, queue, played, image_ids, reactions=(), named=None, endless=()):
    """Flatten every queued (action, offset) and whatever its events spawn, call or branch into.
    `named`, when given, holds the played actions the match enters by name (its engine states
    and reactions); it enters any other by its timeline."""
    scripts = {}
    while queue:
        index, offset = key = queue.pop()
        if key in scripts:
            continue
        script = scripts[key] = flatten(p, c, index, played, offset, reactions, endless)
        image_ids.update(f["image"] for f in script["frames"] if f["image"] not in (0, 8191))
        # A timeline's last jump enters its target, unless played as a clip
        # from its start (the match enters a reaction at any offset): ZENKA's
        # J cancel jumps into her jump + 22 (PC 3187), and ZIRO's KO down past
        # its roll into its own + 16 (PC 830).
        if script["end"] == "jump" and (script["next"] not in played or named is not None and script["next"] not in named or
                                        script["offset"] and (script["next"] not in reactions or script["next"] == index)):
            queue.append((script["next"], script["offset"]))
        for event in script["events"]:
            if event["op"] == "spawn" and event["action"]:
                queue.append((event["action"], event["offset"]))
            if event["op"] == "spawn" and event["busy"]:
                queue.append((event["busy"], event["busyOffset"]))
            # A landing or wall handler (slot 1 or 4) not played as a clip runs
            # its timeline: Yo's Press Hit enters 239 + 15 (PC 3291).
            if event["op"] == "handler" and event["slot"] in (1, 4) and event["action"] not in played:
                queue.append((event["action"], event["offset"]))
            # Hit, guard and box-against-box (slot 5, 0x40eb60) handlers.
            if event["op"] == "handler" and event["slot"] in (2, 3, 5):
                queue.append((event["action"], event["offset"]))
            if event["op"] in ("random", "input", "test", "command") and event["action"]:
                queue.append((event["action"], event["offset"]))
            if event["op"] == "call":
                queue.append((event["action"], 0))
            if event["op"] in ("stock", "life") and event["target"]:
                queue.append((event["target"], event["offset"]))
    for (index, _), script in scripts.items():
        for event in script["events"]:
            rejoin = next((f["pc"] for f in script["frames"] if f["t"] >= event["t"]), None)
            if event.get("called") and "skip" not in event and scripts[event["action"], event["offset"]]["frames"][0]["pc"] != rejoin:
                sys.exit(f"Action {index}'s {event['op']} in a call doesn't rejoin its path; refusing to export.")
    return {f"{i}+{o}" if o else str(i): s for (i, o), s in sorted(scripts.items())}


def spawned(clips):
    """The (action, offset) of every object a clip's displays spawn."""
    return sorted({(e["action"], e["offset"]) for frames in clips.values() for f in frames
                   for e in f.get("events", []) if e["op"] == "spawn" and e["action"]})


def cued(clips, scripts):
    """The sounds the exported clips' and timelines' op 0x03 cues play."""
    ids = {e["index"] for frames in clips.values() for f in frames for e in f.get("events", []) if e["op"] == "sound"}
    return ids | {e["index"] for s in scripts.values() for e in s["events"] if e["op"] == "sound"}


def export_images(c, folder, image_ids, exclude=(), keep=()):
    """Write a player's selected images to public/assets/<folder>/, dropping stale ones.
    `exclude` keeps an index's metadata but skips its write, for images written
    elsewhere (DoraEmon's resampled portrait and generated nameplate).
    `keep` protects indexes written outside native image_ids from the sweep."""
    (PUBLIC / folder).mkdir(parents=True, exist_ok=True)
    # An empty image (Zoma's 2000, which dragon 2 shows as he vanishes) draws nothing.
    image_ids = {index for index in image_ids if c.images[index].width and c.images[index].height}
    images = []
    for index in sorted(image_ids):
        record = c.images[index]
        pixels, palette, _ = c.pixels_and_palette(index)
        filename = f"{folder}/{index}.png"
        if index not in exclude:
            write_if_changed(PUBLIC / filename, indexed_png(record.width, record.height, pixels, palette, True))
        # One with its own palette (flag 1) keeps it whichever the player draws with.
        images.append(dict(index=index, width=record.width, height=record.height, filename=filename,
                           **({"own": True} if record.flags & 1 else {})))
    kept = {str(index) for index in image_ids} | {str(index) for index in keep}
    for path in (PUBLIC / folder).glob("*.png"):
        if path.stem not in kept:
            path.unlink()
    return images


def rgba_png(width, height, rgba):
    def chunk(kind, value):
        return struct.pack(">I", len(value)) + kind + value + struct.pack(">I", zlib.crc32(kind + value))
    rows = b"".join(b"\0" + rgba[y * width * 4:(y + 1) * width * 4] for y in range(height))
    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0))
            + chunk(b"IDAT", zlib.compress(rows)) + chunk(b"IEND", b""))


def image_rgba(c, index):
    """An image as RGBA, black transparent as indexed_png's tRNS draws it."""
    pixels, palette, _ = c.pixels_and_palette(index)
    out = bytearray()
    for i in pixels:
        r, g, b = palette[i * 4 + 2], palette[i * 4 + 1], palette[i * 4]
        out += bytes((r, g, b, 255 if r or g or b else 0))
    return out


def decode_rgba_png(data):
    """An 8-bit non-interlaced truecolour+alpha PNG (colour type 6) as (width, height, RGBA bytes).
    The signs' lettering is drawn in exactly this shape; anything else refuses."""
    if data[:8] != b"\x89PNG\r\n\x1a\n":
        sys.exit("The lettering is not a PNG; refusing to export.")
    pos, idat, width, height = 8, bytearray(), None, None
    while pos < len(data):
        length, kind = struct.unpack_from(">I4s", data, pos)
        payload = data[pos + 8:pos + 8 + length]
        if kind == b"IHDR":
            width, height, depth, colour, _, _, interlace = struct.unpack(">IIBBBBB", payload)
            if depth != 8 or colour != 6 or interlace != 0:
                sys.exit(f"The lettering is depth {depth}, colour type {colour}, interlace {interlace}, "
                         "not 8-bit RGBA; refusing to export.")
        elif kind == b"IDAT":
            idat += payload
        pos += 12 + length
    raw = zlib.decompress(bytes(idat))
    stride = width * 4
    out = bytearray(width * height * 4)
    at = 0
    for y in range(height):
        filter_ = raw[at]
        at += 1
        for i in range(stride):
            x = raw[at]
            at += 1
            a = out[y * stride + i - 4] if i >= 4 else 0
            b = out[(y - 1) * stride + i] if y else 0
            cc = out[(y - 1) * stride + i - 4] if y and i >= 4 else 0
            if filter_ == 0:
                v = x
            elif filter_ == 1:
                v = x + a
            elif filter_ == 2:
                v = x + b
            elif filter_ == 3:
                v = x + (a + b) // 2
            elif filter_ == 4:
                p = a + b - cc
                pa, pb, pc = abs(p - a), abs(p - b), abs(p - cc)
                v = x + (a if pa <= pb and pa <= pc else b if pb <= pc else cc)
            else:
                sys.exit(f"The lettering uses unknown PNG filter {filter_}; refusing to export.")
            out[y * stride + i] = v & 255
    return width, height, out


def rotate_hue(r, g, b, shift):
    """RGB hue-shifted `shift` degrees in HLS, lightness/saturation untouched."""
    h, l, s = colorsys.rgb_to_hls(r / 255, g / 255, b / 255)
    rr, gg, bb = colorsys.hls_to_rgb(((h * 360 + shift) % 360) / 360, l, s)
    return round(rr * 255), round(gg * 255), round(bb * 255)


def sign_board(frame, shift, lettering, name, lettering_shift=None):
    """A sign board composited from a blank frame and lettering, both (width, height, RGBA):
    the frame hue-shifted `shift` degrees in HLS (lightness, saturation and alpha untouched),
    the lettering given `lettering_shift` or the same shift — it reads as one sign — then
    composited source-over centred both ways, its ink sitting where the native signs centre
    theirs (x ≈ 129, y ≈ 102 in the 260×204 board). Returns the board's RGBA."""
    (width, height, frame_rgba), (letter_width, letter_height, letters) = frame, lettering
    if letter_width > width or letter_height > height:
        raise ValueError(f"{name}: lettering {letter_width}x{letter_height} exceeds frame {width}x{height}")
    frame_rgba, letters = bytearray(frame_rgba), bytearray(letters)
    if lettering_shift is None:
        lettering_shift = shift
    for rgba, count, hue_shift in ((frame_rgba, width * height, shift),
                                   (letters, letter_width * letter_height, lettering_shift)):
        for i in range(count):
            at = i * 4
            rgba[at:at + 3] = bytes(rotate_hue(rgba[at], rgba[at + 1], rgba[at + 2], hue_shift))
    x0, y0 = (width - letter_width) // 2, (height - letter_height) // 2
    for ly in range(letter_height):
        for lx in range(letter_width):
            s = (ly * letter_width + lx) * 4
            sa = letters[s + 3]
            if not sa:
                continue
            d = ((y0 + ly) * width + x0 + lx) * 4
            da = frame_rgba[d + 3]
            inv = 255 - sa
            oa = sa + da * inv / 255
            for channel in range(3):
                frame_rgba[d + channel] = round((letters[s + channel] * sa + frame_rgba[d + channel] * da * inv / 255) / oa)
            frame_rgba[d + 3] = round(oa)
    return frame_rgba


def chaos_sign(c, used):
    """B.R. CHAOS's authored sign (HPA-770): ZAKU's blank frame 8004 hue-shifted to the violet of
    HPA-765's mockup, HPA-1034's lettering (art/signs/br-chaos.png) composited centred over it.
    Returns the composite as (png, width, height). The board is pinned ZAKU's image 8007, so the
    native source art must not use it: `used` is the export's image indexes, and a collision
    fails the export rather than overwrite native art."""
    if 8007 in used or c.images[8007].width or c.images[8007].height:
        sys.exit("ZAKU's native source art uses image 8007; refusing to export over it.")
    sign_path = ROOT / "art/signs/br-chaos.png"
    if sign_path.is_symlink():
        sys.exit("art/signs/br-chaos.png is a symbolic link; refusing to export.")
    width, height = c.images[8004].width, c.images[8004].height
    frame = (width, height, image_rgba(c, 8004))
    lettering = decode_rgba_png(sign_path.read_bytes())
    # The violet of HPA-765's CHAOS mockup: the pink hue band shifted -63 degrees.
    board = sign_board(frame, -63, lettering, "art/signs/br-chaos.png")
    return rgba_png(width, height, board), width, height


def long_sign(c, used):
    """B.R. LONG's authored sign (HPA-1251): PAC-HELO's blank frame 8004 recoloured green,
    HPA-1034's lettering (art/signs/br-long.png) recoloured with it and composited centred.
    Returns the composite as (png, width, height). The board is pinned PAC-HELO's image 8007,
    so the native source art must not use it: `used` is the export's image indexes, and a
    collision fails the export rather than overwrite native art."""
    if 8007 in used or c.images[8007].width or c.images[8007].height:
        sys.exit("PAC-HELO's native source art uses image 8007; refusing to export over it.")
    sign_path = ROOT / "art/signs/br-long.png"
    if sign_path.is_symlink():
        sys.exit("art/signs/br-long.png is a symbolic link; refusing to export.")
    width, height = c.images[8004].width, c.images[8004].height
    frame = (width, height, image_rgba(c, 8004))
    lettering = decode_rgba_png(sign_path.read_bytes())
    # The mockup's yellow green: the frame's cyan hue band shifted -74 degrees. The
    # lettering is drawn in the pink signs' colours, so it takes +136 to the same green.
    board = sign_board(frame, -74, lettering, "art/signs/br-long.png", 136)
    return rgba_png(width, height, board), width, height


# Authored: the grids paint cell 45 GATE LOCK and his flag byte (0x4452cc +
# 45) is 0, so the original has no face for DoraEmon there. These grids (CHAR
# SELECT's and TEAM VS's) get his image 266 at 1.5×, his eyes at the cell's
# centre, inside the cell's own shape and border.
DORA_GRIDS = {"select": (13, 30), "demo11": (13,)}


def paint_dora_cell(grid, width, face):
    x0, y0, cell_width, cell_height = 128, 345, 25, 72
    face_width, face_height = 98, 133
    for y in range(cell_height):
        for x in range(cell_width):
            at = ((y0 + y) * width + x0 + x) * 4
            r, g, b, a = grid[at:at + 4]
            if not a or r + g + b < 120:
                continue
            sx, sy = x + 92, y + 29
            colour = (30, 60, 140, 255)
            if sx < 147 and sy < 199:
                f = (int((sy + 0.5) / 1.5) * face_width + int((sx + 0.5) / 1.5)) * 4
                if face[f + 3]:
                    colour = face[f:f + 4]
            grid[at:at + 4] = bytes(colour)


# Authored (HPA-1308): SHUWA's seat is 42, the first GATE LOCK cell. CHAR SELECT's grids (VS single's and story's)
# get his face tile (art/shuwa/game/ui/tile.png) upright in the cell's body, the tile's 24 x 60 on the cell's bounding
# box from (52, 344), so the sheared cell windows it as the cast's cells window theirs. TEAM VS's grid keeps his
# GATE LOCK, since TEAM VS keeps his seat shut (select.ts selectable).
def paint_shuwa_cell(grid, width, tile):
    x0, y0 = 52, 344
    for x in range(24):
        # The cell's body is the column's opaque run through its middle; the bars above and below are not it.
        top = bottom = y0 + 30
        while grid[((top - 1) * width + x0 + x) * 4 + 3]:
            top -= 1
        while grid[((bottom + 1) * width + x0 + x) * 4 + 3]:
            bottom += 1
        for y in range(max(top, y0), min(bottom, y0 + 59) + 1):
            at = (y * width + x0 + x) * 4
            r, g, b, _ = grid[at:at + 4]
            if r + g + b >= 120:
                grid[at:at + 4] = tile[((y - y0) * 24 + x) * 4:((y - y0) * 24 + x) * 4 + 4]


def png_rgba(content):
    """An 8-bit RGBA, non-interlaced PNG's pixels (the committed art's, as ui.py saves them)."""
    width, height = png_size(content)
    if content[24:29] != bytes((8, 6, 0, 0, 0)):
        sys.exit("A committed PNG is not 8-bit RGBA; refusing to export.")
    data, at = b"", 8
    while at < len(content):
        size = struct.unpack(">I", content[at:at + 4])[0]
        if content[at + 4:at + 8] == b"IDAT":
            data += content[at + 8:at + 8 + size]
        at += size + 12
    raw, stride, out, prev = zlib.decompress(data), width * 4, bytearray(), bytearray(width * 4)
    for y in range(height):
        kind, row = raw[y * (stride + 1)], bytearray(raw[y * (stride + 1) + 1:(y + 1) * (stride + 1)])
        for i in range(stride):
            a, b, c = row[i - 4] if i >= 4 else 0, prev[i], prev[i - 4] if i >= 4 else 0
            if kind == 1:
                row[i] = (row[i] + a) & 255
            elif kind == 2:
                row[i] = (row[i] + b) & 255
            elif kind == 3:
                row[i] = (row[i] + (a + b) // 2) & 255
            elif kind == 4:
                pa, pb, pc = abs(b - c), abs(a - c), abs(a + b - 2 * c)
                row[i] = (row[i] + (a if pa <= pb and pa <= pc else b if pb <= pc else c)) & 255
        out += row
        prev = row
    return out


def export_palettes(c, image_ids):
    """The player's eight palettes (+0x11c, 0x420 bytes apart), which its objects draw with by the
    palette the select chose (0x40ccf2), as each palette's 0xRRGGBB for every colour the images without
    their own palette show in palette 0. Black, which draws nothing, is left out."""
    def rgb(palette, i):
        b, g, r = c.palette_bank[palette * 0x420 + i * 4:palette * 0x420 + i * 4 + 3]
        return r << 16 | g << 8 | b
    used = set()
    for index in image_ids:
        record = c.images[index]
        if record.width and record.height and not record.flags & 1:
            used.update(c.decode(index))
    rows = {}
    for i in sorted(used):
        row = [rgb(palette, i) for palette in range(8)]
        if row[0] and rows.setdefault(row[0], row) != row:
            sys.exit(f"Palette 0's {row[0]:06x} stands for two colours; refusing to export.")
    return list(rows.values())


def write_if_changed(path, content):
    # Avoid restarting a running Vite match when checks regenerate identical assets.
    if not path.exists() or path.read_bytes() != content:
        path.write_bytes(content)


def write_json(path, value):
    write_if_changed(path, (json.dumps(value, ensure_ascii=False, separators=(",", ":")) + "\n").encode("utf8"))


def write_pack(path, images, sounds):
    """A pack packs.ts reads: a u32 header length, the JSON table of each key's [offset, length] in
    the payload (images, then sounds), then the payload. Keys are sorted, so the bytes are deterministic."""
    table, payload = {"images": {}, "sounds": {}}, bytearray()
    for kind, entries in (("images", images), ("sounds", sounds)):
        for key in sorted(entries):
            table[kind][key] = [len(payload), len(entries[key])]
            payload += entries[key]
    header = json.dumps(table, separators=(",", ":")).encode("utf8")
    write_if_changed(path, struct.pack("<I", len(header)) + header + bytes(payload))


def counter_records(p, index):
    """The PCs of the op 0x1f records on variables 2 and 4 that open one of
    Giant's or ERUS's reactions, before its first display (PCs 723, 744,
    ...; ERUS's 787, 789, ...), and on global 10 (ZAKU's PC 751, ...)."""
    action, pcs = p.action(index), []
    for pc in range(action.start + 1, action.end):
        record = p.records[pc]
        if record[0] == 0x0c:
            break
        if record[0] == 0x1f and record[4] in (0x42, 0x44, 0x8a):
            pcs.append(pc)
    return pcs


def player(name, sha256):
    source = RESEARCH / f"extracted/{name}.PLAYER"
    if not source.exists():
        sys.exit("Missing handoff. Place scwu-web-handoff/ beside package.json, then run bun run assets.")
    data = source.read_bytes()
    if hashlib.sha256(data).hexdigest() != sha256:
        sys.exit(f"{name} source hash differs from the verified handoff; refusing to export.")
    c = Container(data)
    return data, c, Program(c)


# Records that name another action: its u16's range, then the offset byte.
ACTION_REFERENCES = {0x02: (2, 4, 4), 0x09: (2, 4, None), 0x0a: (1, 3, 3), 0x10: (2, 4, None),
                     0x11: (2, 4, None), 0x16: (2, 4, 4), 0x1f: (1, 3, 3), 0x20: (6, 8, 8), 0x24: (1, 3, None)}


def gameplay(p, index, skip=()):
    """An action's display lengths and gameplay records, without the action
    numbers and record offsets they name, which each container lays out its
    own way (an op 0x1e of type 1 names one), a header's level, an op 0x1e of
    mode 0 (no window), a set's unused compare value or the records at `skip`."""
    action, out = p.action(index), []
    for pc in range(action.start + 1, action.end):
        if pc in skip:
            continue
        record = bytearray(p.records[pc])
        op = record[0]
        if op == 0x0c:
            out.append(("display", display_record(p, pc)["duration"]))
        if op in (0x03, 0x04, 0x0c, 0x0e, 0x19, 0x23, 0x25) or op == 0x1e and not record[1] & 7:
            continue
        if op == 0x1f and record[5] == 1:
            record[9:] = bytes(len(record) - 9)
        if op == 0x1e and record[1] >> 3 & 7 == 1:
            record[3:5] = bytes(2)
        if op in ACTION_REFERENCES:
            start, end, offset = ACTION_REFERENCES[op]
            record[start:end] = bytes(end - start)
            if offset is not None:
                record[offset] = 0
        out.append(record.hex())
    return out


# Twins of Ryuko's victim actions: the response table pairs them (a response
# id selects each one's own), with their landing and follow-up actions.
ZOMA_TWINS = {
    "guard": (149, 149), "crouchGuard": (151, 151), "airGuard": (153, 153),
    "blockHeavy": (154, 154), "crouchBlockHeavy": (156, 156), "airBlockHeavy": (158, 158),
    "hit": (73, 74), "airHit": (74, 75), "hitHeavy": (75, 76), "airHitHeavy": (76, 77),
    "jumpHit": (77, 78), "drillDown": (135, 136),
    "blockRapid": (163, 163), "crouchBlockRapid": (165, 165), "airBlockRapid": (167, 167),
    "timeStopGuard": (168, 168), "crouchTimeStopGuard": (170, 170), "airTimeStopGuard": (172, 172),
    "dstToss": (129, 130), "dstTossSpin": (130, 131), "dstTossSpin2": (131, 132),
    "twist": (85, 86), "twisting": (86, 87), "twisting2": (87, 88),
    "hitPull": (121, 122), "blockStop": (159, 159), "crouchBlockStop": (161, 161),
    "launchDown": (123, 124), "slamBounce": (124, 125), "bounceDown": (147, 147),
    "launchUp": (81, 82), "launchAway": (80, 81), "sweep": (79, 80),
    "grabbed": (128, 129), "knockdown": (146, 146), "getUp": (145, 145),
    "ko": (60, 58), "koAgain": (61, 59), "down": (62, 60), "lose": (59, 57),
    "hitRapid": (83, 84), "airHitRapid": (84, 85), "rushAirHit": (122, 123),
    "fly": (97, 98), "flySpin": (98, 99), "shock": (88, 90), "shockLoop": (90, 91),
    "fb": (110, 111), "fbb": (111, 112), "fbh": (112, 113), "chuckToss": (132, 133),
    "uppercut": (96, 97), "stun": (108, 109), "airStun": (109, 110),
    # 'ヒット DRAGON Fireball' (125) plays as the uppercut (96) does; Yinan
    # (126) rises straight up.
    "dragonFireball": (125, 126), "liftUp": (126, 127), "tatumakiIn": (99, 100), "tatumakiOut": (100, 101),
    "fireLaunch": (104, 105), "flySide": (91, 92), "flySideWall": (95, 96), "twistSide": (136, 137),
    "twistFly": (93, 94), "twistWall": (94, 95), "gonMiss": (137, 138), "chuckUp": (134, 135),
    # Giant's moves': 'ヒット Fly twis' (92), 'GIANT!! MUSIC ATTACK' (133) and
    # 'Chuck 消える' (143).
    "twistSideHit": (92, 93), "musicAttack": (133, 134), "vanish": (143, 143),
    # G Suneo's EX D Driver's: 'ヒット ERUS INATUMA' (118), its rp (119) and
    # ERUS INATUMA AIR (120).
    "inatuma": (118, 119), "inatumaRp": (119, 120), "airInatuma": (120, 121),
    # 'ヒット ICE Punch' (106) and its air form (107), which play as ERUS
    # INATUMA's do.
    "icePunch": (106, 107), "airIcePunch": (107, 108),
    # SAKUYA's K3 Hit New's: 'ヒット Chain pull back' (105).
    "chainPull": (105, 106),
    # HISO's GUN SHOT's: 'ヒット HISO stop' (113), whose op 0x16 enters its air
    # form (114) off the floor (PC 1455); both play as ICE Punch's do.
    "hisoStop": (113, 114), "airHisoStop": (114, 115),
    # Yo's GIGA PRESS's: 'Chuck Yo' (140).
    "chuckYo": (140, 140),
}
# The other players lay theirs out alike, but for Kiki's KOs and lose action
# (+0x75a0: 58), one later.
KIKI_TWINS = dict(ZOMA_TWINS, ko=(60, 59), koAgain=(61, 60), down=(62, 61), lose=(59, 58))
# Chung's sit three after Zoma's, his twists four (his ★変なＴＥＣＨ, 89,
# comes before them), and his KOs and lose action as Kiki's.
CHUNG_TWINS = {name: (r, z + (4 if name in ("twist", "twisting", "twisting2") else 3))
               for name, (r, z) in ZOMA_TWINS.items()} | {
    name: KIKI_TWINS[name] for name in ("ko", "koAgain", "down", "lose")}
# Amiro's sit four after Zoma's, five for BEAM Air and the twists (her ★変な
# ＴＥＣＨ, 89, comes before them), and her KOs and lose action one after
# Kiki's.
AMIRO_TWINS = {name: (r, z + (5 if name in ("airHitRapid", "twist", "twisting", "twisting2") else 4))
               for name, (r, z) in ZOMA_TWINS.items()} | {
    name: (r, k + 2) for name, (r, k) in KIKI_TWINS.items() if name in ("ko", "koAgain", "down", "lose")}
# ANMC P's sit one after Zoma's, his Twising 2 two (his ★変なＴＥＣＨ, 89, comes
# before it), his KOs and lose action three after Ryuko's, and each guard
# before its CONO and EX forms.
ANMC_TWINS = {name: (r, z + (2 if name == "twisting2" else 1)) for name, (r, z) in ZOMA_TWINS.items()} | {
    name: (r, r + 3) for name, (r, _) in ZOMA_TWINS.items() if name in ("ko", "koAgain", "down", "lose")} | dict(
    guard=(149, 150), crouchGuard=(151, 154), airGuard=(153, 158), blockHeavy=(154, 160), crouchBlockHeavy=(156, 164),
    airBlockHeavy=(158, 168), blockStop=(159, 170), crouchBlockStop=(161, 174), blockRapid=(163, 178),
    crouchBlockRapid=(165, 182), airBlockRapid=(167, 186), timeStopGuard=(168, 188), crouchTimeStopGuard=(170, 190),
    airTimeStopGuard=(172, 192))
# Giant's sit two after Ryuko's KOs and lose action, four after her other
# reactions, five for the twists and the shock (his ★変なＴＥＣＨ, 89, comes
# before them, hers after) and from Clothes off 500 (his clothes obj 2, 107,
# comes before it), seven from Pull Back (his UNCOUNTER reactions, 126 and
# 127, come before it) and six past her Chuck Hiso (139), which he lacks.
GIANT_TWINS = {name: (r, r + next(d for top, d in ((73, 2), (85, 4), (89, 5), (103, 4), (121, 5), (139, 7), (173, 6))
                                  if r < top)) for name, (r, _) in ZOMA_TWINS.items()}
# G Suneo's sit ten after Ryuko's KOs and lose action, twelve after Ryuko's
# other reactions, thirteen from J Att to the shock (G Suneo's ★変なＴＥＣＨ,
# 89, comes before them, Ryuko's after) and eleven past Ryuko's Chuck Hiso
# (139), which G Suneo lacks.
SUNEO_TWINS = {name: (r, r + next(d for top, d in ((73, 10), (77, 12), (89, 13), (139, 12), (173, 11))
                                  if r < top)) for name, (r, _) in ZOMA_TWINS.items()}
# Yo's sit two after Zoma's, three for Twis and Twis 2 (Yo's ★変なＴＥＣＨ, 89,
# comes before them, Zoma's after), so Yo's KOs and lose action are Ryuko's.
YO_TWINS = {name: (r, z + (3 if name in ("twisting", "twisting2") else 2)) for name, (r, z) in ZOMA_TWINS.items()}
# SIN's sit three after Ryuko's KOs and lose action, four after Ryuko's other
# reactions, five for the twists and the shock (SIN's ★変なＴＥＣＨ, 89, comes
# before them, Ryuko's after) and from Clothes off 500 (SIN's clothes obj2,
# 107, comes before it).
SIN_TWINS = {name: (r, r + next(d for top, d in ((73, 3), (85, 4), (89, 5), (103, 4), (173, 5)) if r < top))
             for name, (r, _) in ZOMA_TWINS.items()}
# LIZARD's sit three after Ryuko's, four for the twists and the shock (his
# ★変なＴＥＣＨ, 89, comes before them, Ryuko's after) and two past Ryuko's
# Chuck Hiso (139), which he lacks.
LIZARD_TWINS = {name: (r, r + next(d for top, d in ((86, 3), (89, 4), (139, 3), (173, 2)) if r < top))
                for name, (r, _) in ZOMA_TWINS.items()}
# KAY's sit as Ryuko's KOs and lose action, three after her other reactions,
# four for the twists and the shock (his ★変なＴＥＣＨ, 89, comes before them),
# six from Chain pull back (his own FB, FBB and FBH, 108–110, come before it,
# two before Ryuko's) and five from Pull Back (his UNCOUNTER reactions, 124
# and 125, come before it).
KAY_TWINS = {name: (r, r + next(d for top, d in ((73, 0), (86, 3), (89, 4), (105, 3), (110, 6), (113, -2), (121, 3),
                                                  (173, 5)) if r < top)) for name, (r, _) in ZOMA_TWINS.items()}
# DIDO's sit three after Ryuko's KOs and lose action, six after her other
# reactions and seven from BEAM Stand to SHOCK INFINITY (her ★変なＴＥＣＨ,
# 89, comes before them).
DIDO_TWINS = {name: (r, r + next(d for top, d in ((73, 3), (83, 6), (89, 7), (173, 6)) if r < top))
              for name, (r, _) in ZOMA_TWINS.items()}
# SAKUYA's sit thirteen after Ryuko's KOs and lose action, nineteen after her
# other reactions, eighteen from Shock (her ★変なＴＥＣＨ, 89, comes before
# them, Ryuko's after), but for FB and FBB, which swap places (129, 128);
# twenty from Pull Back (her UNCOUNTER reactions, 139 and 140, come before
# it), nineteen past Ryuko's Chuck Hiso (139), which she lacks, and twenty
# from the guards (her *EFF GUARD, 168, comes before them).
SAKUYA_TWINS = {name: (r, r + next(d for top, d in ((73, 13), (89, 19), (110, 18), (111, 19), (112, 17), (121, 18),
                                                     (139, 20), (148, 19), (173, 20)) if r < top))
                for name, (r, _) in ZOMA_TWINS.items()}
# ALEX's sit two after Ryuko's KOs and lose action, six after her other
# reactions, seven from BEAM Stand to SHOCK INFINITY (his ★変なＴＥＣＨ, 89,
# comes before them), six from Shock, seven from Clothes off 500 (his clothes
# obj2, 109, comes before it), ten from Chain pull back (his own FB, FBB and
# FBH, 112–114, come before it, two after Ryuko's), seven from HISO stop and
# nine from Pull Back (his UNCOUNTER reactions, 128 and 129, come before it).
ALEX_TWINS = {name: (r, r + next(d for top, d in ((73, 2), (83, 6), (89, 7), (103, 6), (105, 7), (110, 10), (113, 2),
                                                   (121, 7), (173, 9)) if r < top))
              for name, (r, _) in ZOMA_TWINS.items()}
# SOU's sit five after Ryuko's KOs and lose action, ten after her other
# reactions, eleven from DOWN to SHOCK INFINITY (his ★変なＴＥＣＨ, 89, comes
# before them, Ryuko's after).
SOU_TWINS = {name: (r, r + next(d for top, d in ((73, 5), (79, 10), (89, 11), (173, 10)) if r < top))
             for name, (r, _) in ZOMA_TWINS.items()}
# HISO's sit as Ryuko's KOs and lose action, six after her other reactions,
# seven from BEAM Stand to SHOCK INFINITY (his ★変なＴＥＣＨ, 89, comes before
# them, Ryuko's after), six from Shock, but for FBB and FBH, which swap places
# (118, 117), and eight from Pull Back (his UNCOUNTER reactions, 127 and 128,
# come before it).
HISO_TWINS = {name: (r, r + next(d for top, d in ((73, 0), (83, 6), (89, 7), (111, 6), (112, 7), (113, 5), (121, 6),
                                                   (173, 8)) if r < top)) for name, (r, _) in ZOMA_TWINS.items()}
# ERUS's sit two after Ryuko's KOs and lose action, seven after her other
# reactions, eight from BEAM Stand to SHOCK INFINITY (her ★変なＴＥＣＨ, 89,
# comes before them, Ryuko's after), seven from Shock, fifteen for FB, FBB and
# FBH, which come after her DRAGON Yinan (125–127), four from HISO stop, nine
# from Pull Back (her FB, FBB and FBH and her UNCOUNTER reactions, 128 and
# 129, come before it) and eight past Ryuko's Chuck Hiso (139), which she lacks.
ERUS_TWINS = {name: (r, r + next(d for top, d in ((73, 2), (83, 7), (89, 8), (110, 7), (113, 15), (121, 4), (139, 9),
                                                   (173, 8)) if r < top)) for name, (r, _) in ZOMA_TWINS.items()}
# OS FENG's sit nine after Ryuko's KOs and lose action, seventeen after her
# other reactions up to SHOCK INFINITY (his ★変なＴＥＣＨ, 89, comes before
# them, Ryuko's after), sixteen from Shock, seventeen from Clothes off 500
# (his second clothes obj, 119, comes before it) and sixteen past Ryuko's
# Chuck Hiso (139), which he lacks.
FENG_TWINS = {name: (r, r + next(d for top, d in ((73, 9), (89, 17), (103, 16), (140, 17), (173, 16)) if r < top))
              for name, (r, _) in ZOMA_TWINS.items()}
# SEAN's sit one after Ryuko's KOs and lose action, five after her other
# reactions up to BEAM Stand, six from BEAM air to SHOCK INFINITY (his
# ★変なＴＥＣＨ, 89, comes between his BEAM Stand and BEAM Air, Ryuko's after
# SHOCK INFIN), five from Shock, seven from Clothes off 500 (his CLOTHES OBJ2
# and OBJ3, 108 and 109, come before it), six past Ryuko's Chuck Hiso (139),
# which he lacks, and seven from the guards (his *gard eff, 155, comes before
# them).
SEAN_TWINS = {name: (r, r + next(d for top, d in ((73, 1), (84, 5), (89, 6), (103, 5), (140, 7), (149, 6), (173, 7))
                                 if r < top)) for name, (r, _) in ZOMA_TWINS.items()}
# GON's sit ten after Ryuko's KOs and lose action, thirteen after her light
# hits and her heavy standing one (his ★変なＴＥＣＨ, 89, comes after them),
# fourteen from the heavy air hit to SHOCK INFINITY (Ryuko's ★ comes after
# it), thirteen from Shock, fifteen from Pull Back (his UNCOUNTER DOWN and Air
# Fire, 134 and 135, come before it) and fourteen past Ryuko's Chuck Hiso
# (139), which he lacks.
GON_TWINS = {name: (r, r + next(d for top, d in ((73, 10), (76, 13), (89, 14), (121, 13), (139, 15), (173, 14))
                                if r < top)) for name, (r, _) in ZOMA_TWINS.items()}
# KATE's sit where Ryuko's do for her KOs and lose action, six after her
# other reactions up to Hit Up Shack (88), seven from BEAM Stand to SHOCK
# INFINITY (her ★変なＴＥＣＨ, 89, comes before them, Ryuko's after), six from
# Shock, fourteen for FB, FBB and FBH, which come after her ERUS INATUMA air
# (123), three from HISO stop, eight from Pull Back (her FB, FBB and FBH and
# her UNCOUNTER reactions, 127 and 128, come before it), seven past Ryuko's
# Chuck Hiso (139), which she lacks, and eight from the guards (her *gard
# eff, 156, comes before them).
KATE_TWINS = {name: (r, r + next(d for top, d in ((73, 0), (83, 6), (89, 7), (110, 6), (113, 14), (121, 3), (139, 8),
                                                   (149, 7), (173, 8)) if r < top)) for name, (r, _) in ZOMA_TWINS.items()}
# REMU's sit two after Ryuko's KOs and lose action, six after his other
# reactions up to Hit Up Shack (88), seven from BEAM Stand to SHOCK INFINITY
# (his ★変なＴＥＣＨ, 89, comes before them, Ryuko's after), six from Shock
# to clothes obj (108), eight from Clothes off500 to rambu stop AIR (his
# clothes obj 2 and 3, 109–110, come before them), sixteen for FB, FBB and
# FBH, which come after his ERUS INATUMA AIR (125), five from HISO stop to
# ERUS INATUMA AIR, and ten from Pull Back (his FB, FBB and FBH and his
# UNCOUNTER reactions, 129 and 130, come before it).
REMU_TWINS = {name: (r, r + next(d for top, d in ((73, 2), (83, 6), (89, 7), (103, 6), (110, 8), (113, 16), (121, 5),
                                                   (173, 10)) if r < top)) for name, (r, _) in ZOMA_TWINS.items()}
# REAR's sit one after Ryuko's KOs and lose action, five after his other
# reactions up to BEAM Stand (88), six from BEAM air to SHOCK INFINITY (his
# ★変なＴＥＣＨ, 89, comes between them), five from Shock to Chuck OGI BALL
# (143), four from Chuck Yo, past Ryuko's Chuck Hiso (139), which he lacks,
# and five from the guards (his *gard eff, 153, comes before them).
REAR_TWINS = {name: (r, r + next(d for top, d in ((73, 1), (84, 5), (89, 6), (139, 5), (149, 4), (173, 5)) if r < top))
              for name, (r, _) in ZOMA_TWINS.items()}
# GIGI's sit two before Ryuko's KOs and lose action, two after his other
# reactions, three for Twis 2 and SHOCK INFINITY (his ★変なＴＥＣＨ, 89, comes
# between Twis and Twis 2), two from Shock, three from Clothes off500 (his
# Clothes obj 2, 105, comes before it), six from Chain pull back (his own FB,
# FBB and FBH, 108–110, come before it, two before Ryuko's), three from HISO
# stop, five from Pull Back (his UNCOUNTER reactions, 124 and 125, come
# before it) and four past Ryuko's Chuck Hiso (139), which he lacks.
GIGI_TWINS = {name: (r, r + next(d for top, d in ((73, -2), (87, 2), (89, 3), (103, 2), (105, 3), (110, 6), (113, -2),
                                                   (121, 3), (139, 5), (173, 4)) if r < top))
              for name, (r, _) in ZOMA_TWINS.items()}
# SWW's sit one before Ryuko's KOs and lose action, two after his other
# reactions, three for Twis 2 and SHOCK INFINITY (his ★変なＴＥＣＨ, 89, comes
# between Twis and Twis 2), two from Shock to ICE Punch air, five for the
# rambu stops (his own FB, FBB and FBH, 110–112, come before them, where
# Ryuko's are), two from HISO stop, four from Pull Back (his UNCOUNTER
# reactions, 123 and 124, come before it) and three past Ryuko's Chuck Hiso
# (139), which he lacks.
SWW_TWINS = {name: (r, r + next(d for top, d in ((73, -1), (87, 2), (89, 3), (108, 2), (110, 5), (113, 0), (121, 2),
                                                  (139, 4), (173, 3)) if r < top))
             for name, (r, _) in ZOMA_TWINS.items()}
# OGI's sit four after Ryuko's KOs and lose action, seven after his other
# reactions up to HIT UP, eight from Hit Up Shack to SHOCK INFINITY (his ★変な
# ＴＥＣＨ, 89, comes before them, Ryuko's after), seven from Shock to Hisa
# side wall (102), eight from Clothes off500 (his CLOTHES OBJ1, 109, comes
# before his clothes obj) and seven past Ryuko's Chuck Hiso (139), which he
# lacks.
OGI_TWINS = {name: (r, r + next(d for top, d in ((73, 4), (82, 7), (89, 8), (102, 7), (139, 8), (173, 7)) if r < top))
             for name, (r, _) in ZOMA_TWINS.items()}
# ZIRO's sit eight after Ryuko's KOs and lose action (his KO down 2 and 3,
# random lose, make hikari and KO Stop, 71–77, come after them), seventeen
# after his other reactions up to SHOCK INFINITY, sixteen from Shock to his
# clothes obj1 (118; his Clother obj 2, 119, comes after it), seventeen from
# Clothes off500 and sixteen past Ryuko's Chuck Hiso (139), which he lacks,
# as he does a ★変なＴＥＣＨ.
ZIRO_TWINS = {name: (r, r + next(d for top, d in ((73, 8), (89, 17), (103, 16), (139, 17), (173, 16)) if r < top))
              for name, (r, _) in ZOMA_TWINS.items()}
# MASA's sit thirty-seven after Ryuko's KOs and lose action, thirty-nine from
# KO DOWN (his KO 2 and KO 2 2nd, 99–100, come before his KO down), forty-
# seven after his other reactions up to SHOCK INFINITY, forty-six from Shock
# (his ★変なＴＥＣＨ, 89, sits among his basic actions) and forty-five past
# Ryuko's Chuck Hiso (139), which he lacks.
MASA_TWINS = {name: (r, r + next(d for top, d in ((62, 37), (73, 39), (89, 47), (139, 46), (173, 45)) if r < top))
              for name, (r, _) in ZOMA_TWINS.items()}
# 3-TIMES's sit thirty-six after Ryuko's KOs and lose action, thirty-eight
# from KO DOWN (his KO 2 and KO 2 2nd, 98–99, come before his KO down),
# forty-four after his other reactions up to SHOCK INFINITY, forty-three from
# Shock (his ★変なＴＥＣＨ, 89, sits among his basic actions) and forty-two
# past Ryuko's Chuck Hiso (139), which he lacks; his guards follow one another
# from 191, without Ryuko's COUNTER NO forms between them.
TIMES_TWINS = {name: (r, r + next(d for top, d in ((62, 36), (73, 38), (89, 44), (139, 43), (149, 42)) if r < top))
               for name, (r, _) in ZOMA_TWINS.items() if r < 149} | {
    name: (r, 191 + i) for i, (r, name) in enumerate(sorted((r, n) for n, (r, _) in ZOMA_TWINS.items() if r >= 149))}
# ZENKA's sit nineteen after Ryuko's KOs and lose action (he has no WIN
# STAND), twenty-two after his other reactions up to SHOCK INFINITY, twenty-one
# from Shock (his ★変なＴＥＣＨ, 89, sits among his basic actions), twenty past
# Ryuko's Chuck Hiso (139), which he lacks, and twenty-one again from her DOWN
# header (144), past his blank 164.
ZENKA_TWINS = {name: (r, r + next(d for top, d in ((73, 19), (89, 22), (139, 21), (144, 20), (173, 21)) if r < top))
               for name, (r, _) in ZOMA_TWINS.items()}
# Z-MEGA's sit eight after Ryuko's KOs and lose action (his Win2, 66, takes
# WIN STAND's place), twelve after her other reactions up to the heavy air hit,
# thirteen from J Att to SHOCK INFINITY (his ★変なＴＥＣＨ, 89, sits before
# them, hers after), twelve from Shock, eleven past her Chuck Hiso (139), which
# he lacks, and twelve again from her DOWN header (144), past his RAMDOM GET UP
# (156); his guards follow one after another from 162, as 3-TIMES's.
ZMEGA_TWINS = {name: (r, r + next(d for top, d in ((63, 8), (77, 12), (89, 13), (139, 12), (144, 11), (149, 12))
                                  if r < top))
               for name, (r, _) in ZOMA_TWINS.items() if r < 149} | {
    name: (r, 162 + i) for i, (r, name) in enumerate(sorted((r, n) for n, (r, _) in ZOMA_TWINS.items() if r >= 149))}
# ALPHA's sit thirty-eight after Ryuko's reactions up to SHOCK INFINITY (his
# ★変なＴＥＣＨ, 89, sits among his KOs), thirty-seven from Shock, thirty-eight
# from Clothes off500 (his clothes obj2, 140, follows his clothes obj) and
# thirty-seven past her Chuck Hiso (139), which he lacks. His lose action is 負け
# (83), which falls through to KO NORMAL (88, PC 1032); his KO Boss forms
# (84–87), which his yowai form skips (PC 1025), come before it, and its 2nd
# (90) and KO down after his ★.
ALPHA_TWINS = {name: (r, r + next(d for top, d in ((89, 38), (103, 37), (139, 38), (173, 37)) if r < top))
               for name, (r, _) in ZOMA_TWINS.items()} | dict(lose=(59, 83), ko=(60, 88), koAgain=(61, 90), down=(62, 91))
# SHIN-Z's sit nine after Ryuko's KOs and lose action, fourteen after her light
# hits, fifteen from the heavy ones to SHOCK INFINITY (his ★変なＴＥＣＨ, 89,
# sits among them), fourteen from Shock, thirteen past her Chuck Hiso (139),
# which he lacks, and fourteen again from her DOWN header (144), past his
# RAMDOM GET UP (158); his guards follow one after another from 164, as
# Z-MEGA's.
SHINZ_TWINS = {name: (r, r + next(d for top, d in ((73, 9), (75, 14), (89, 15), (139, 14), (144, 13), (149, 14))
                                  if r < top))
               for name, (r, _) in ZOMA_TWINS.items() if r < 149} | {
    name: (r, 164 + i) for i, (r, name) in enumerate(sorted((r, n) for n, (r, _) in ZOMA_TWINS.items() if r >= 149))}
# ZAKU's sit one before Ryuko's KOs and lose action, then as SHIN-Z's to her
# Chuck Hiso (139), which he lacks too, and thirteen on through her DOWN
# section; his guards follow one after another from 162.
ZAKU_TWINS = {name: (r, r + next(d for top, d in ((73, -1), (75, 14), (89, 15), (139, 14), (149, 13)) if r < top))
              for name, (r, _) in ZOMA_TWINS.items() if r < 149} | {
    name: (r, 162 + i) for i, (r, name) in enumerate(sorted((r, n) for n, (r, _) in ZOMA_TWINS.items() if r >= 149))}
# GOLF's sit thirteen before ZAKU's KOs and lose action and twenty-eight before
# his reactions; twenty-nine from the heavy hits to Clothes off500, since the
# ★変なＴＥＣＨ every player keeps at 89 follows them in GOLF's file and sits
# among them in ZAKU's; twenty-eight again from Fire Hisa; and twenty-seven
# from the DOWN header, past an empty action (129).
GOLF_TWINS = {name: (r, z - next((d for top, d in ((73, 13), (89, 28), (118, 29), (157, 28)) if z < top), 27))
              for name, (r, z) in ZAKU_TWINS.items()}
# ASURA's sit as GOLF's to Chuck 消える (128), then one before them from the
# DOWN header, since he lacks GOLF's empty 129.
ASURA_TWINS = {name: (r, g - (g > 129)) for name, (r, g) in GOLF_TWINS.items()}
# TTRO's sit at Ryuko's KOs and lose action, one after her other reactions,
# two for SHOCK INFINITY (his ★変なＴＥＣＨ, 89, sits before it, hers after),
# and level with them past her Chuck Hiso (139), which he lacks; his guards
# follow one after another from 149.
TTRO_TWINS = {name: (r, r + next(d for top, d in ((73, 0), (88, 1), (89, 2), (139, 1), (149, 0)) if r < top))
              for name, (r, _) in ZOMA_TWINS.items() if r < 149} | {
    name: (r, 149 + i) for i, (r, name) in enumerate(sorted((r, n) for n, (r, _) in ZOMA_TWINS.items() if r >= 149))}
# ASTROMAN's sit one before Ryuko's, two for her Shock rp (his Shock, 88,
# since his ★変なＴＥＣＨ follows it at 89) and past her Chuck Hiso (139),
# which he lacks; his guards follow one after another from 147.
ASTROMAN_TWINS = {name: (r, r - 1 - (r == 90 or r >= 140)) for name, (r, _) in ZOMA_TWINS.items() if r < 149} | {
    name: (r, 147 + i) for i, (r, name) in enumerate(sorted((r, n) for n, (r, _) in ZOMA_TWINS.items() if r >= 149))}
# YINAN's sit 33 after Ryuko's, 34 from her light hit to SHOCK INFINITY,
# again from her Chuck Yo, and 35 from her Pull Back to her Chuck GON MISS.
YINAN_TWINS = {name: (r, r + next((d for top, d in ((73, 33), (89, 34), (121, 33), (140, 35)) if r < top), 34))
               for name, (r, _) in ZOMA_TWINS.items()}
# AYA's sit 26 after Ryuko's, 30 from her light hit to SHOCK INFINITY, 29 from
# her Shock rp (AYA lacks her ★変なＴＥＣＨ, 89), 31 from her Pull Back to her
# Chuck OGI BALL, and 30 from her Chuck Yo (AYA lacks her Chuck Hiso, 139).
AYA_TWINS = {name: (r, r + next((d for top, d in ((73, 26), (90, 30), (121, 29), (139, 31)) if r < top), 30))
             for name, (r, _) in ZOMA_TWINS.items()}
# DoraEmon's sit 25 after Ryuko's hits to her J atttack (he lacks her J
# atttack 2, 78), 24 from her DOWN to SHOCK INFINITY, 23 from her Shock rp
# (his ★変なＴＥＣＨ, 89, sits among his basic actions), 22 past her Chuck
# Hiso (139), which he lacks, and 23 again from her guards, past his *gard
# eff (171). His lose action 負け (68) jumps to KO NORMAL (69, PC 771), which
# tests variable 3 for 30 into >KO NORMAL 2nd (71, PC 777) and lands into KO
# down (76, PC 796), past KO NORMAL CPU (70) and his KO RELOAD forms (72–75).
DORA_TWINS = {name: (r, r + next((d for top, d in ((79, 25), (89, 24), (139, 23), (149, 22)) if r < top), 23))
              for name, (r, _) in ZOMA_TWINS.items()} | dict(lose=(59, 68), ko=(60, 69), koAgain=(61, 71), down=(62, 76))
# RARIO's sit eight before Ryuko's KOs and lose action, seven before her
# other reactions up to SHOCK INFINITY, eight from her Shock rp (his ★変な
# ＴＥＣＨ, 89, follows his DRAGON P), seven again from FLY NO HIT, three from
# her Chuck GON MISS (his DOWN section, 130–133, comes before it), four past
# her Chuck Hiso (139), which he lacks, and fourteen before her DOWN section;
# his guards follow one after another from 141.
RARIO_TWINS = {name: (r, r + next(d for top, d in ((63, -8), (89, -7), (97, -8), (137, -7), (139, -3), (144, -4),
                                                   (149, -14)) if r < top))
               for name, (r, _) in ZOMA_TWINS.items() if r < 149} | {
    name: (r, 141 + i) for i, (r, name) in enumerate(sorted((r, n) for n, (r, _) in ZOMA_TWINS.items() if r >= 149))}
# TRAINING's, RARIO's practice copy, sit 24 before Ryuko's KOs and lose
# action, 26 before her other reactions up to SHOCK INFINITY, 27 from her
# Shock rp to ERUS INATUMA, 26 from her INATUMA rp (his ★変なＴＥＣＨ, 92,
# follows his ERUS INATUMA), 22 from her Chuck GON MISS (his DOWN section,
# 111–114, comes before it), 23 past her Chuck Hiso (139), which he lacks,
# and 33 before her DOWN section; his guards follow one after another from
# 122.
TRAINING_TWINS = {name: (r, r + next(d for top, d in ((63, -24), (89, -26), (119, -27), (137, -26), (139, -22),
                                                      (144, -23), (149, -33)) if r < top))
                  for name, (r, _) in ZOMA_TWINS.items() if r < 149} | {
    name: (r, 122 + i) for i, (r, name) in enumerate(sorted((r, n) for n, (r, _) in ZOMA_TWINS.items() if r >= 149))}
# As in Ryuko's export, these play from their timelines (or only open one),
# not as clips, so flattening follows their jumps.
TIMELINES = {"lose", "hitRapid", "airHitRapid", "rushAirHit", "fly", "flySpin", "shock", "shockLoop",
             "fb", "fbb", "fbh", "stun", "airStun"}
# The reactions whose op 0x01 commands, op 0x20 rolls and branches the match
# plays, the lose action that opens every KO, the air guards and GON MISS,
# whose op 0x15s after its float the match runs.
SCRIPTED = ["airHit", "sweep", "hitHeavy", "airHitHeavy", "jumpHit", "launchAway", "hitRapid", "airHitRapid", "shock",
            "uppercut", "liftUp", "tatumakiIn", "tatumakiOut", "flySide", "fly", "stun", "airStun", "rushAirHit", "chuckToss", "airGuard", "airBlockHeavy",
            "airBlockRapid", "airTimeStopGuard", "lose", "ko", "down", "musicAttack", "airInatuma", "airIcePunch", "chainPull",
            "airHisoStop", "dstToss", "hitPull", "twistSideHit", "gonMiss"]

# The responses whose reactions only some players' moves reach, which the
# match plays from the victim's own timeline: Clothes off and Clothes off 500
# (46, 47: ZENKA's grabs), Chuck OGI BALL (62: OGI's, REAR's, Amiro's and
# YINAN's throws), RARIO grow, YARA and 1UP (65–67: his mushrooms), and
# Chuck Zmega and Chuck ShinZ (74, 75: the GIGA presses' op 0x14).
OWN_TIMELINES = (46, 47, 62, 65, 66, 67, 74, 75)

GUARDS = ("guard", "crouchGuard", "airGuard", "blockHeavy", "crouchBlockHeavy", "airBlockHeavy", "blockStop",
          "crouchBlockStop", "blockRapid", "crouchBlockRapid", "airBlockRapid", "timeStopGuard",
          "crouchTimeStopGuard", "airTimeStopGuard")

# Each other player: its file and hash; the engine's own states, from its
# default-action table (+0x757a) and its jumps' landing handler (slot 1); its
# twins of Ryuko's victim actions, and those that differ beyond their
# numbering and layout; its result and darkening actions; and the images
# its HUD face (+0x75a6) and *name action show. Each note on a Vs. intro
# records its 開始時 path, which the match plays as a script (entrants),
# DoraEmon's aside.
FIGHTERS = {
    "zoma": dict(
        source=("02 ZOMA", "bfc7a239fb33782fac6ff6c6ff22a2f50d0d8abc59c2182052e9cc32a422ff0e"),
        neutral={"idle": 1, "walk": 2, "backwalk": 3, "jump": 4, "land": 10,  # PC 42
                 "crouchEnter": 18, "crouch": 19, "stand": 20, "turn": 23, "crouchTurn": 24},
        twins=ZOMA_TWINS,
        differ={
            # P+K (0x2090) where Ryuko's counter checks Hit Up, and 10 ticks for
            # Ryuko's 8; the crouching guard adds 2 power to Zoma (op 0x15).
            "guard", "crouchGuard",
            # An op 0x20 that rolls which displays play.
            "jumpHit",
            # Op 0x1a after op 0x15, both before the first display.
            "launchDown",
            # Ryuko's clear player variable 3 (knockdowns) and set 6 (the shock);
            # the KOs test and set variable 3 at 30, not 40 and 50, and KO DOWN
            # global 15 equal to 100, not above 99. The KO's last display waits
            # for landing (1205 ticks, not 0).
            "knockdown", "bounceDown", "shock", "ko", "down",
            # Display lengths after the reaction's motion commands.
            "dstTossSpin2", "airHitRapid", "rushAirHit", "shockLoop", "airStun",
            # Ryuko's deletes objects 7-9 and rolls whether to skip its sound.
            "chuckToss",
            # Ryuko's also deletes object 7, and rolls rand % 6 > 2 to her rand % 3 > 1.
            "uppercut", "dragonFireball", "liftUp",
            # What the port doesn't play: no landing handler for a flight that
            # only rises, its last waits' lengths, and slot 4 set before the
            # spin, not as it starts.
            "flySide", "flySideWall", "twistSide",
            # Op 0x16 after clearing the variables, which Ryuko's ERUS INATUMA
            # AIR clears instead (PCs 1541, 1568–1571).
            "inatuma", "airInatuma",
        },
        # Results: WIN and the draw call DEMO STAND once (PCs 542, 630). Her
        # super darkening panel, image 1009 (action 40). The Vs. intro: 28
        # jumps to 開始時 BR (30) + 3 (PCs 265, 301), which spawns Black and OP
        # super Charge (36, PCs 303–304) and jumps to Start N (31) + 2 (PC
        # 306), as Ryuko's 32 to 33 + 4.
        actions=dict(win=56, winStand=41, draw=63, black=40),
        # 2001: the HUD face action 71 shows; 340: the name *name (64) shows.
        image_ids={2001, 340},
    ),
    "kiki": dict(
        source=("03 KIKI", "257ea3cc05c2a91815074efbb0029b7b0a3770590fc80b058db37e891077152a"),
        neutral={"idle": 1, "walk": 2, "backwalk": 3, "jump": 4, "land": 9,  # PC 51
                 "crouchEnter": 18, "crouch": 19, "stand": 20, "turn": 23, "crouchTurn": 24},
        twins=KIKI_TWINS,
        differ={
            # Hit Up, as Ryuko's counter, but within 10 ticks, as Zoma's.
            "guard", "crouchGuard",
            # Ryuko's and Zoma's also clear player variable 14 (the darkening),
            # 8 and 6.
            "airHitHeavy", "launchAway", "lose",
            # Zoma's op 0x20 that rolls which displays play.
            "jumpHit",
            # Zoma's order of op 0x1a and op 0x15, and raw vx −800 at PC 1522,
            # not −500.
            "launchDown",
            # Zoma's KO tests and landing wait.
            "ko", "down",
            # Zoma's display lengths.
            "rushAirHit", "shock", "shockLoop", "airStun",
            # No op 0x20.
            "uppercut", "dragonFireball", "liftUp",
            # Zoma's.
            "flySide", "flySideWall", "twistSide",
            # Op 0x16 after clearing the variables, which Ryuko's ERUS INATUMA
            # AIR clears instead (PCs 1541, 1568–1571).
            "inatuma", "airInatuma",
        },
        # Results: WIN calls DEMO Stand (28) once, then 'win rp' (57) three
        # times (PCs 534, 536), and the draw calls DEMO Stand once (PC 620).
        # Her darkening panel, image 1009 (action 42). The Vs. intro: 30
        # jumps to 32 for global 3 = 0 (PC 283), which shows its 50-tick
        # display, as KGT 13 holds global 14 at 10 (PC 318), spawns Black and
        # OP super Charge (38, PCs 320–321), then jumps to Round 1 (33) + 2 (PC
        # 323).
        actions=dict(win=56, winStand=28, winRp=57, draw=64, black=42),
        # 2001: the HUD face action 71 shows (PC 666); 217: *name (65, PC 627).
        image_ids={2001, 217},
    ),
    "chung": dict(
        source=("04 CHUNG", "cb02ee1f8fa70bc14006d1b19ea1b5dc648601e618c0601be2c07113ad693c5d"),
        neutral={"idle": 1, "walk": 2, "backwalk": 3, "jump": 4, "land": 9,  # PC 56
                 "crouchEnter": 17, "crouch": 18, "stand": 19, "turn": 22, "crouchTurn": 23},
        twins=CHUNG_TWINS,
        differ={
            # Kiki's Hit Up within 10 ticks.
            "guard", "crouchGuard",
            # Raw vy −420 (PCs 2158, 2287), not −450.
            "airBlockHeavy", "airBlockRapid",
            # Op 0x20 rolls rand % 3 > 1 to Ryuko's rand % 6 > 2.
            "hitHeavy", "airHitHeavy", "tatumakiIn", "tatumakiOut", "chainPull",
            # Zoma's, rolling rand % 3 > 1.
            "uppercut", "dragonFireball", "liftUp",
            # Clears variable 14 first and doesn't roll.
            "jumpHit",
            # Kiki's raw vx −800 (PC 1582).
            "launchDown",
            # No op 0x20.
            "launchAway", "chuckToss",
            # Zoma's KO tests and landing wait, and her shock.
            "ko", "down", "shock",
            # Two displays (20, 10) after the motion commands, not three.
            "rushAirHit", "airStun",
            # Zoma's, and flySide rolls rand % 3 > 1 as well.
            "flySide", "flySideWall", "twistSide",
            # Op 0x16 after clearing the variables, which Ryuko's ERUS INATUMA
            # AIR clears instead (PCs 1541, 1568–1571).
            "inatuma", "airInatuma",
            # A 70-tick display (PC 1812) to Ryuko's 5 before it loops.
            "chuckYo",
        },
        # Results: WIN calls Demo stand (27) once (PC 543), spawns P3 smoke1
        # (188) behind a blank display and holds image 293; the draw calls 27
        # once (PC 628). Her darkening panel, image 1009 (action 43). The Vs.
        # intro, as Kiki's: 30 jumps to 32 (PC 287), which shows its 50-tick
        # display, as KGT 13 holds global 14 at 10 (PC 324), spawns Black and
        # OP super Charge (39, PCs 326–327), then jumps to ROUND 1 (33) + 2 (PC
        # 329), which calls Demo stand.
        actions=dict(win=57, winStand=27, draw=64, black=43),
        # 2000–2002: the HUD faces action 73 shows, cycling in EX mode (PCs
        # 675–692), as Ryuko's; 375: *name (65, PC 635).
        image_ids={2000, 2001, 2002, 375},
    ),
    "amiro": dict(
        source=("05 AMIRO", "786492ec12d3187c62999aa4e8032285e79b7d155f1b25035e17e7aca368bde9"),
        neutral={"idle": 1, "walk": 2, "backwalk": 3, "jump": 4, "land": 9,  # PC 59
                 "crouchEnter": 17, "crouch": 18, "stand": 19, "turn": 22, "crouchTurn": 23},
        twins=AMIRO_TWINS,
        differ={
            # Kiki's Hit Up within 10 ticks.
            "guard", "crouchGuard",
            # Her hit reactions and lose action also clear player variable 7,
            # her NT field's (op 0x1f selector 0x47, PCs 658, 817, ...).
            "hit", "airHit", "jumpHit", "drillDown", "dstToss", "twist", "hitPull", "launchUp", "grabbed",
            "lose", "fireLaunch", "gonMiss", "chuckUp", "fly", "airHitHeavy", "hitHeavy", "tatumakiIn",
            "twistSideHit", "musicAttack", "vanish", "icePunch", "airIcePunch",
            # Chung's rand % 3 > 1, beside that.
            "launchAway", "chuckToss", "uppercut", "dragonFireball", "liftUp", "chainPull",
            # Rand % 4 > 2 to Ryuko's rand % 3 > 1, and airStun's two waits
            # as one.
            "hitRapid", "airHitRapid", "stun", "airStun",
            # Rolls rand % 3 > 1 to skip its sound (PC 990).
            "sweep",
            # Kiki's raw vx −800 (PC 1883).
            "launchDown",
            # Raw vx −300 (PC 1398), not −500.
            "tatumakiOut",
            # The same lengths split across more displays; KO DOWN's first
            # wait 12 ticks, not 10, and Zoma's KO tests and landing wait.
            "knockdown", "bounceDown", "ko", "down",
            # Zoma's.
            "rushAirHit", "shock", "flySide", "flySideWall", "twistSide",
            # Op 0x16 after clearing the variables, which Ryuko's ERUS INATUMA
            # AIR clears instead (PCs 1541, 1568–1571).
            "inatuma", "airInatuma",
            # Clears variable 7 too, with Chung's 70-tick display (PC 2138).
            "chuckYo",
            # Clears variable 7 first (PC 1644), as G Suneo's does.
            "hisoStop",
        },
        # Results: WIN calls Demo stand (27) once (PC 638) and loops image 197
        # (PC 649); the draw calls 27 once (PC 736) and steps forward at raw
        # 500 (PC 738, resultScripts). Her darkening panel, image
        # 1009 (action 45). The Vs. intro: 29 jumps to 31 for global 3 = 0 (PC
        # 307), which shows its 50-tick display, as KGT 13 holds global 14 at
        # 10 (PC 345), spawns Black and OP super Charge (41, PCs 347–348), then
        # jumps to Round BR (33, PC 350), which drives her in on her car and
        # calls Demo stand.
        actions=dict(win=59, winStand=27, draw=66, black=45),
        # 2000–2002: the HUD faces action 75 shows, cycling in EX mode (PCs
        # 786–803), as Ryuko's; 427: *name (67, PC 746).
        image_ids={2000, 2001, 2002, 427},
    ),
    "anmc": dict(
        source=("06 ANMC P", "0f4d92aaafd0d6bf6e410034ec2af28d1d5d8a337ae05bf1bf2cae49bb3e4b4f"),
        neutral={"idle": 1, "walk": 2, "backwalk": 3, "jump": 4, "land": 10,  # PC 52
                 "crouchEnter": 20, "crouch": 21, "stand": 22, "turn": 25, "crouchTurn": 26},
        twins=ANMC_TWINS,
        differ={
            # Each jumps to its EX form while variable 0 is 100 (op 0x1f, PCs
            # 1970, 2015, ...), past its op 0x15; Kiki's Hit Up within 10 ticks.
            "guard", "crouchGuard", "airGuard", "blockHeavy", "crouchBlockHeavy", "airBlockHeavy", "blockStop",
            "crouchBlockStop", "blockRapid", "crouchBlockRapid", "airBlockRapid", "timeStopGuard",
            "crouchTimeStopGuard", "airTimeStopGuard",
            # Zoma's op 0x20 that rolls which displays play.
            "jumpHit",
            # Rolls rand % 6 > 2 to skip its sound (PC 1719).
            "dstToss",
            # Op 0x01 before op 0x02 (PCs 1700–1701).
            "grabbed",
            # Kiki's raw vx −800 (PC 1631).
            "launchDown",
            # Zoma's KO tests, Ryuko's landing wait; Zoma's KO DOWN.
            "ko", "down",
            # Amiro's rand % 4 > 2, and airStun's two waits as one.
            "hitRapid", "airHitRapid", "stun", "airStun",
            # Op 0x15 gives the victim 5 power and the attacker 3 (PC 1229), not
            # Ryuko's 3 and none.
            "tatumakiOut",
            # Kiki's, with no op 0x20.
            "uppercut", "dragonFireball", "liftUp",
            # Zoma's.
            "dstTossSpin2", "rushAirHit", "shock", "flySide", "flySideWall", "twistSide",
            # Op 0x16 after clearing the variables, which Ryuko's ERUS INATUMA
            # AIR clears instead (PCs 1541, 1568–1571).
            "inatuma", "airInatuma",
            # Chung's 70-tick display (PC 1869).
            "chuckYo",
        },
        # Results: WIN calls DEMO STAND (30) once (PC 571) and holds image 324
        # (PC 582); the draw calls 30 once (PC 675). WIN's rand % 11 > 6 into
        # Win 2 (60, PC 572), a jetpack flight up at raw vy −300 (PC 586),
        # rolls in the match (resultScripts). His darkening panel, image 1009
        # (action 45). The Vs. intro: 32 jumps to 開始時 BR (34) for global 3 = 0
        # (PC 310), which shows its 50-tick display, as KGT 13 holds global 14
        # at 10 (PC 348), spawns Black and OP SUPER CHARGE (41, PCs 350–351),
        # then jumps to Round 1 (35) + 2 (PC 353).
        actions=dict(win=59, winStand=30, draw=68, black=45),
        # 2000–2002: the HUD faces action 72 shows, cycling in EX mode (PCs
        # 717–735), as Ryuko's; 183: *name (69, PC 682).
        image_ids={2000, 2001, 2002, 183},
    ),
    "giant": dict(
        source=("07 GIANT", "0e01c719854071802462cd0dc15c45331349f2d769940fe4cac783e401a4026b"),
        neutral={"idle": 1, "walk": 2, "backwalk": 3, "jump": 4, "land": 9,  # PC 41
                 "crouchEnter": 18, "crouch": 19, "stand": 20, "turn": 23, "crouchTurn": 24},
        twins=GIANT_TWINS,
        # Beside the op 0x1f on his counter's variable 4 each opens with
        # (counter_records), which the match plays:
        differ={
            # Kiki's Hit Up within 10 ticks (PC 2164), and no op 0x1e window
            # (PC 2160) where Ryuko's opens one for COUNTER HIT (PC 2012).
            "guard", "crouchGuard", "blockHeavy", "crouchBlockHeavy", "blockStop", "crouchBlockStop",
            "blockRapid", "crouchBlockRapid", "timeStopGuard", "crouchTimeStopGuard",
            # Chung's rand % 3 > 1 to Ryuko's rand % 6 > 2, or no op 0x20.
            "hitHeavy", "airHitHeavy", "tatumakiIn", "tatumakiOut", "launchAway", "chuckToss", "chainPull",
            # Kiki's raw vx −800 (PC 1799).
            "launchDown",
            # Clear player variable 14, not 1 (PCs 2126, 2142).
            "knockdown", "bounceDown",
            # 15 and 5 ticks (PCs 2121–2122) to Ryuko's three tens.
            "getUp",
            # Zoma's KO tests (PC 577), landing wait and KO DOWN; his shock
            # clears variable 1 where Ryuko's sets 6 (PC 1042).
            "ko", "down", "shock",
            # ANMC P's rand % 4 > 2.
            "hitRapid", "stun",
            # Zoma's.
            "rushAirHit", "airStun", "uppercut", "dragonFireball", "liftUp", "flySide", "flySideWall", "twistSide",
            # His own MUSIC ATTACK loops one display, spawning love heart (440)
            # each pass (PC 1944), with no roll.
            "musicAttack",
            # His own copies of hit heavy, BEAM Stand and HISA (79, 87, 84),
            # clearing variable 4, where Ryuko's jump to hers; FB and FBH give
            # the striker 10 power, as hers do (PCs 1464, 1528).
            "fb", "fbb", "fbh",
            # Op 0x16 after clearing the variables, which Ryuko's ERUS INATUMA
            # AIR clears instead (PCs 1541, 1568–1571).
            "inatuma", "airInatuma",
        },
        # Responses 69 and 70 (Kiki's En300, ANMC P's jump fire ball) enter his
        # UNCOUNTER DOWN and Air Fire (126, 127), copies of DOWN and J Att
        # that clear variable 4 where those test it. Air Fire's op 0x01 sets
        # vx −250 where J Att's adds it to the halted victim's 0 (PCs 1720,
        # 828), and it counts no variable 5; the match plays both copies.
        aliases={126: 79, 127: 77},
        # Results: WIN calls Demo Stand (28) once (PC 553) and loops PCs
        # 560–563 (PC 564); the draw calls 28 once (PC 645). His darkening
        # panel, image 1009 (action 43). The Vs. intro, as Kiki's: 30 jumps to
        # 32 for global 3 = 0 (PC 268), which shows its 50-tick display, as KGT
        # 13 holds global 14 at 10 (PC 305), spawns Black and OP super Charge
        # (39, PCs 307–308), then jumps to Round 1 (33) + 2 (PC 310).
        actions=dict(win=60, winStand=28, winLoop=(60, 9), draw=67, black=43),
        # 2000–2002: the HUD faces action 74 shows, cycling in EX mode (PCs
        # 690–707), as Ryuko's; 349: *name (68, PC 652).
        image_ids={2000, 2001, 2002, 349},
    ),
    "suneo": dict(
        source=("08 G SUNEO", "6be2def813d42d32253912faaa1bc8f70497bca79b8653ec26662bf870736d33"),
        neutral={"idle": 1, "walk": 2, "backwalk": 3, "jump": 4, "land": 9,  # PC 68
                 "crouchEnter": 20, "crouch": 21, "stand": 22, "turn": 25, "crouchTurn": 26},
        twins=SUNEO_TWINS,
        differ={
            # Giant's: Kiki's Hit Up within 10 ticks (PC 2112), and no op 0x1e
            # window where Ryuko's opens one for COUNTER HIT.
            "guard", "crouchGuard", "blockHeavy", "crouchBlockHeavy", "blockStop", "crouchBlockStop",
            "blockRapid", "crouchBlockRapid", "timeStopGuard", "crouchTimeStopGuard",
            # Clear player variable 7 first (PCs 877, 896, ...), which only
            # *-*-*-sc super (279) sets (PCs 4186–4196) and nothing tests; most
            # wait 1005 or 1030 ticks for landing, or hold (0), to Ryuko's 1205.
            "hit", "airHit", "dstToss", "twist", "hitPull", "grabbed", "fly", "gonMiss", "twistSideHit", "sweep",
            "fireLaunch", "launchUp", "icePunch", "airIcePunch",
            # With Chung's rand % 3 > 1 to Ryuko's rand % 6 > 2, or no op 0x20;
            # J Att rolls it to skip its sound (PC 971), where hers has none.
            "hitHeavy", "airHitHeavy", "jumpHit", "launchAway", "tatumakiIn", "tatumakiOut", "chuckToss",
            "uppercut", "dragonFireball", "liftUp", "chainPull",
            # With rand % 6 > 2, or > 3 in the air, to Ryuko's rand % 3 > 1, and
            # one 20-tick wait for her two tens.
            "hitRapid", "airHitRapid", "stun", "airStun", "rushAirHit",
            # With variable 14 cleared before the op 0x15, not after.
            "drillDown", "twistSide", "musicAttack", "vanish", "chuckUp",
            # With Zoma's order of op 0x1a and op 0x15, and Kiki's raw vx −800
            # (PC 1756).
            "launchDown",
            # With variable 4 (PC 2064), which only HAMMER NEW Land K10 tests
            # (PC 5119) and nothing sets; the same lengths split across more
            # displays, as the get-up's 5 and 5 ticks to Ryuko's 10.
            "knockdown", "bounceDown", "getUp",
            # 5-tick spins to Ryuko's 7.
            "dstTossSpin2",
            # Zoma's KO tests (PC 727) and KO DOWN, a 1005-tick landing wait;
            # her lose action keeps variable 6, and her shock doesn't set it.
            "ko", "koAgain", "down", "lose", "shock",
            # Zoma's.
            "flySide", "flySideWall",
            # Op 0x16 after clearing the variables, which Ryuko's ERUS INATUMA
            # AIR clears instead (PCs 1541, 1568–1571).
            "inatuma", "airInatuma",
            # Clears variable 7 first and 14 before 8 and 5, not after.
            "chuckYo",
            # Clears variable 7 first (PC 1567), as Amiro's does.
            "hisoStop",
        },
        # Results: 勝ち (66) calls Demo stand (49) once (PC 695), then 'win talk'
        # (67) seven times (PC 707), and holds image 416 (PC 709); the draw
        # calls 49 once (PC 798). 勝ち's rand % 5 > 3 into Random win (52, PC
        # 696) and its rand % 3 > 1 between sounds 10 and 11 (PC 702) roll in
        # the match (resultScripts). Her darkening panel, image 1009 (action
        # 47). The Vs. intro: 開始時 (32) jumps to 開始時 BR (34) for global 3 = 0
        # (PC 337), which, as KGT 13 holds global 14 at 10 (PC 375), shows
        # images 394 and 395 for 46 ticks under op 0x23 colour (PCs 376–380),
        # then two 2-tick displays (PCs 382, 384) around its spawn of OP obj
        # (30, PC 383), spawns Black and OP super Charge (43, PCs 386–387),
        # then jumps to Round 1 (35) + 3 (PC 389), which in EX mode ends on
        # BR's last pose (34 + 16, PC 390) for variable 0 = 100 (PC 410).
        actions=dict(win=66, winStand=49, winRp=67, draw=75, black=47),
        # 2000–2002 and 2006: the HUD faces action 81 shows, cycling 2002,
        # 2006, 2000 and 2006 in EX mode (PCs 845–863); 601: *name (76, PC 808).
        image_ids={2000, 2001, 2002, 2006, 601},
    ),
    "yo": dict(
        source=("09 YO", "f235ef166878351309dd48b8ae90c1283d79a42f3311d423d67874d142723383"),
        neutral={"idle": 1, "walk": 2, "backwalk": 3, "jump": 4, "land": 11,  # PC 45
                 "crouchEnter": 19, "crouch": 20, "stand": 21, "turn": 24, "crouchTurn": 25},
        twins=YO_TWINS,
        differ={
            # Giant's: Kiki's Hit Up within 10 ticks (PC 1909), and no op 0x1e
            # window where Ryuko's opens one for COUNTER HIT.
            "guard", "crouchGuard", "blockHeavy", "crouchBlockHeavy", "blockStop", "crouchBlockStop",
            "blockRapid", "crouchBlockRapid", "timeStopGuard", "crouchTimeStopGuard",
            # Chung's rand % 3 > 1 to Ryuko's rand % 6 > 2, or no op 0x20; TWIS
            # SIDE FLY rolls it to skip its sound (PC 1072), where Ryuko's has none,
            # which the match plays.
            "hitHeavy", "airHitHeavy", "tatumakiIn", "tatumakiOut", "launchAway", "chuckToss", "twistSideHit",
            "chainPull",
            # Zoma's, rolling rand % 3 > 1 (PC 1133); DRAGON Fireball and Yinan
            # hold their last display (0) where Ryuko's wait 1205 ticks for landing.
            "uppercut", "dragonFireball", "liftUp",
            # Clears variable 8 before 6 (PCs 817–818), not after.
            "jumpHit",
            # Zoma's order of op 0x1a and op 0x15, and Kiki's raw vx −800 (PC 1582).
            "launchDown",
            # Zoma's KO tests (PC 613), landing wait and KO DOWN (PC 661), and
            # Zoma's shock, which doesn't set variable 6.
            "ko", "down", "shock",
            # Zoma's.
            "rushAirHit", "airStun", "twistSide",
            # Chung's: flySide rolls rand % 3 > 1 as well.
            "flySide", "flySideWall",
            # Clears variable 14 before 8 and 5 (PC 1849), not after.
            "vanish",
            # Op 0x16 after clearing the variables, which Ryuko's ERUS INATUMA
            # AIR clears instead (PCs 1541, 1568–1571).
            "inatuma", "airInatuma",
        },
        # Results: 勝ち (58) calls Demo Stand (29) once (PC 596) and holds image
        # 350 (PC 602); the draw calls 29 once (PC 681). The darkening panel,
        # image 1009 (action 44). The Vs. intro: 開始時 (32) jumps to 開始時 BR
        # (34) for global 3 = 0 (PC 331), which shows its 50-tick display, as
        # KGT 13 holds global 14 at 10 (PC 367), spawns Black and OP super
        # Charge (40, PCs 369–370), then jumps to Round 1 (35) + 5 (PC 372),
        # which walks in (PC 378) and calls Demo Stand three times (PC 392).
        actions=dict(win=58, winStand=29, draw=65, black=44),
        # 2001: the HUD face action 73 shows (PC 728); 390: *name (66, PC 688).
        image_ids={2001, 390},
    ),
    "sin": dict(
        source=("10 SIN", "59a429d7b8a621408c89f71314327bd5b87fb219be1a51a8fa3701169d32119f"),
        neutral={"idle": 1, "walk": 2, "backwalk": 3, "jump": 4, "land": 10,  # PC 71
                 "crouchEnter": 19, "crouch": 20, "stand": 21, "turn": 24, "crouchTurn": 25},
        twins=SIN_TWINS,
        differ={
            # Giant's: Kiki's Hit Up within 10 ticks (PC 1971), and no op 0x1e
            # window where Ryuko's opens one for COUNTER HIT.
            "guard", "crouchGuard", "blockHeavy", "crouchBlockHeavy", "blockStop", "crouchBlockStop",
            "blockRapid", "crouchBlockRapid", "timeStopGuard", "crouchTimeStopGuard",
            # Chung's rand % 3 > 1 to Ryuko's rand % 6 > 2, or no op 0x20; TWIS
            # SIDE FLY and the sweep roll it to skip their sound (PCs 1116, 913),
            # where Ryuko's have none, which the match plays.
            "hitHeavy", "airHitHeavy", "tatumakiIn", "tatumakiOut", "launchAway", "chuckToss", "twistSideHit",
            "sweep", "chainPull",
            # Zoma's, rolling rand % 3 > 1.
            "uppercut", "dragonFireball", "liftUp",
            # Zoma's order of op 0x1a and op 0x15, and Kiki's raw vx −800 (PC 1638).
            "launchDown",
            # Op 0x01 before op 0x02 (PCs 1707–1708), as ANMC P's.
            "grabbed",
            # 5 and 5 ticks to Ryuko's 10.
            "getUp",
            # Zoma's KO tests (PC 635), landing wait and KO DOWN (PC 683), and
            # Zoma's shock, which doesn't set variable 6.
            "ko", "down", "shock",
            # Zoma's.
            "rushAirHit", "airStun", "twistSide",
            # Chung's: flySide rolls rand % 3 > 1 as well.
            "flySide", "flySideWall",
            # Yo's: clears variable 14 before 8 and 5, not after.
            "vanish",
            # Op 0x16 after clearing the variables, which Ryuko's ERUS INATUMA
            # AIR clears instead (PCs 1541, 1568–1571).
            "inatuma", "airInatuma",
            # Its op 0x16 (PC 1458) before clearing the variables, not after.
            "hisoStop",
        },
        # Results: 勝ち (60) calls STAND DEMO 2 (30) once (PC 612), spawns WIN RP
        # (61, PC 616) and loops PCs 617–618 (PC 619); the draw calls 30 once
        # (PC 703); in EX mode STAND DEMO 2 plays STAND DEMO (29) for variable
        # 0 = 10 (PC 324, winStandEx). The darkening panel, image 1009 (action
        # 46). The Vs. intro: 開始時 (33) jumps to 開始時 BR (35) for global 3 = 0
        # (PC 349), which shows its 50-tick display, as KGT 13 holds global 14
        # at 10 (PC 388), spawns Black and OP super Charge (42, PCs 390–391),
        # then jumps to Round 1 (36) + 2 (PC 393), which calls STAND DEMO 2
        # once (PC 404).
        actions=dict(win=60, winStand=30, winLoop=(60, 7), draw=68, black=46),
        # 2000–2002 and 2006: the HUD faces action 73 shows, cycling as G
        # Suneo's in EX mode (PCs 756–774); 368: *name (70, PC 721).
        image_ids={2000, 2001, 2002, 2006, 368},
    ),
    "lizard": dict(
        source=("11 LIZARD", "cf0db727644d3ca90e1bc19ff61b2c6f58cc5fae5bd9c154f0af147757e48e4e"),
        neutral={"idle": 1, "walk": 2, "backwalk": 3, "jump": 4, "land": 10,  # PC 52
                 "crouchEnter": 19, "crouch": 20, "stand": 21, "turn": 24, "crouchTurn": 25},
        twins=LIZARD_TWINS,
        differ={
            # Giant's: Kiki's Hit Up within 10 ticks (PC 1956), and no op 0x1e
            # window where Ryuko's opens one for COUNTER HIT.
            "guard", "crouchGuard", "blockHeavy", "crouchBlockHeavy", "blockStop", "crouchBlockStop",
            "blockRapid", "crouchBlockRapid", "timeStopGuard", "crouchTimeStopGuard",
            # Zoma's op 0x20 that rolls which displays play (PC 866).
            "jumpHit",
            # Zoma's order of op 0x1a and op 0x15, and Kiki's raw vx −800 (PC 1623).
            "launchDown",
            # Chung's: no op 0x20.
            "launchAway",
            # Op 0x01 before op 0x02 (PCs 1692–1693), as ANMC P's.
            "grabbed",
            # Zoma's KO tests (PC 651) and KO DOWN (PC 699: its op 0x1f's
            # r[6:9], which a test doesn't read, 0x4138d1), and Zoma's shock,
            # which doesn't set variable 6.
            "ko", "down", "shock",
            # Zoma's.
            "rushAirHit", "airStun", "flySide", "twistSide",
            # Chung's.
            "flySideWall",
            # Yo's: clears variable 14 before 8 and 5, not after.
            "vanish",
            # Op 0x16 after clearing the variables, which Ryuko's ERUS INATUMA
            # AIR clears instead (PCs 1541, 1568–1571).
            "inatuma", "airInatuma",
        },
        # Results: 勝ち (60) cues its sound (PC 628) and calls 'win RP' (61)
        # ten times (PC 629) before its displays, so it plays flattened with
        # its call of DEMO STAND (29, PC 627); it holds image 409 (PC 638).
        # The draw calls 29 once (PC 719). The darkening panel, image 1009
        # (action 46). The Vs. intro: 開始時 (31) jumps to 開始時 BR (33) for
        # global 3 = 0 (PC 329), which shows its 48-tick display, as KGT 13
        # holds global 14 at 10 (PC 365); it leaps in and lands into OP lend
        # (36, slot 1 at PC 383).
        actions=dict(win=60, winStand=29, draw=68, black=46),
        flat={"win"},
        # 2001: the HUD face action 73 shows (PC 764); 217: *name (69, PC 727).
        image_ids={2001, 217},
    ),
    "kay": dict(
        source=("12 KAY", "03fc1e8d1ca8b145efbeb7dbd50c58c4a1b1fd1e9175d8e9efd0ddb15c29403b"),
        neutral={"idle": 1, "walk": 2, "backwalk": 3, "jump": 4, "land": 9,  # PC 47
                 "crouchEnter": 18, "crouch": 19, "stand": 20, "turn": 23, "crouchTurn": 24},
        twins=KAY_TWINS,
        # Beside the op 0x1f on his counter's variable 4 each opens with
        # (counter_records), which the match plays:
        differ={
            # Giant's, without his clearing of variable 14 (PC 2157): Kiki's
            # Hit Up within 10 ticks (PC 2146), and no op 0x1e window where
            # Ryuko's opens one for COUNTER HIT.
            "guard", "crouchGuard", "blockHeavy", "crouchBlockHeavy", "blockStop", "crouchBlockStop",
            "blockRapid", "crouchBlockRapid", "timeStopGuard", "crouchTimeStopGuard",
            # Ryuko's, without clearing variable 14, and their last display
            # lasts 3 ticks to her 20 (PC 2195), so each air guard frees him
            # 6 ticks in, which their clips give the match.
            "airGuard", "airBlockHeavy", "airBlockRapid", "airTimeStopGuard",
            # Chung's rand % 3 > 1 to Ryuko's rand % 6 > 2, or no op 0x20.
            "hitHeavy", "airHitHeavy", "tatumakiIn", "tatumakiOut", "launchAway", "flySide", "flySideWall", "chainPull",
            # Variable 5 tests (> 4, not > 7, PC 845), which the match plays.
            "jumpHit",
            # A roll that skips its sound (PC 1735), which the match plays.
            "hitPull",
            # Kiki's raw vx −800.
            "launchDown",
            # Op 0x01 before op 0x02, as ANMC P's.
            "grabbed",
            # Zoma's KO tests (PC 613) and KO DOWN (PC 661), but for their
            # op 0x1f's r[6:9], which a test doesn't read (0x4138d1); Zoma's
            # shock, which doesn't set variable 6.
            "ko", "down", "shock",
            # Zoma's.
            "rushAirHit", "airStun", "chuckToss", "uppercut", "dragonFireball", "liftUp", "twistSide", "inatuma",
            # Yo's: clears variable 14 before 8 and 5, not after.
            "vanish",
            # His own copies of hit heavy, BEAM Stand and HISA, as Giant's.
            # FB's op 0x0a (PC 1363) passes three of its six displays, as
            # Ryuko's hit heavy shows; FBB rolls rand % 3 > 1, as Ryuko's
            # BEAM Stand does; FBH credits the striker HISA's 3 power (PC
            # 1408), not 13, and Fire HISA 13 (PC 1324), not 3, which the
            # match keeps per fighter.
            "fb", "fbb", "fbh", "fireLaunch",
            # Held 33 ticks (PC 1559) to Ryuko's 36, so he slides three earlier.
            "hisoStop",
        },
        # Responses 69 and 70 enter his UNCOUNTER DOWN and Air Fire (124,
        # 125), copies of DOWN and J Att that clear variable 4 where those
        # test it, as Giant's (126, 127), which the match plays as copies.
        aliases={124: 79, 125: 77},
        # Results: 勝ち (57) calls Demo stand (28) once (PC 574), hops (PC
        # 579) and, landing into 57 + 10 (slot 1, PC 578), loops WIN RP (58,
        # PC 602) after a roll that picks its sound (PCs 588–596); it plays
        # flattened up to the hop, the match its landing (resultScripts).
        # The draw calls 28 once (PC 681) and holds image 201 (PC 684). The darkening
        # panel, image 1013 (action 43). The Vs. intro: 開始時 (30) jumps to
        # 開始時 BR (32) for global 3 = 0 (PC 307), which shows its 50-tick
        # display, as KGT 13 holds global 14 at 10 (PC 345), spawns OP super
        # Charge (39, PC 348) and jumps to Round 1 (33) + 5 (PC 350), which
        # walks in (PC 356) and calls Demo stand twice (PC 368).
        actions=dict(win=57, winStand=28, draw=65, black=43),
        flat={"win"},
        # 2000–2002: the HUD faces action 73 shows, cycling in EX mode (PCs
        # 727–745), as Ryuko's; 464: *name (66, PC 688).
        image_ids={2000, 2001, 2002, 464},
    ),
    "dido": dict(
        source=("13 DIDO", "08129bdd2501e0172c1ee54f389237132e41834ea3efb1954ffc22b24c2bf0d2"),
        neutral={"idle": 1, "walk": 2, "backwalk": 3, "jump": 4, "land": 10,  # PC 42
                 "crouchEnter": 19, "crouch": 20, "stand": 21, "turn": 24, "crouchTurn": 25},
        twins=DIDO_TWINS,
        differ={
            # Giant's: Kiki's Hit Up within 10 ticks (PC 2183), and no op 0x1e
            # window where Ryuko's opens one for COUNTER HIT. Stop Stand, time
            # stand and time stop stand hold their slide 23 ticks to his 10
            # (PCs 2320, 2381, 2446), which their clips give the match.
            "guard", "crouchGuard", "blockHeavy", "crouchBlockHeavy", "blockStop", "crouchBlockStop",
            "blockRapid", "crouchBlockRapid", "timeStopGuard", "crouchTimeStopGuard",
            # Chung's rand % 3 > 1 to Ryuko's rand % 6 > 2, or no op 0x20.
            "hitHeavy", "airHitHeavy", "tatumakiIn", "tatumakiOut", "launchAway", "flySide", "flySideWall", "chainPull",
            # Kiki's raw vx −800.
            "launchDown",
            # Op 0x01 before op 0x02, as ANMC P's.
            "grabbed",
            # Zoma's KO tests and KO DOWN, but for their op 0x1f's r[6:9],
            # which a test doesn't read (0x4138d1); Zoma's shock, which
            # doesn't set variable 6.
            "ko", "down", "shock",
            # Kiki's: doesn't clear variable 6.
            "lose",
            # Zoma's.
            "rushAirHit", "airStun", "chuckToss", "uppercut", "dragonFireball", "liftUp", "twistSide",
            # Op 0x16 after clearing the variables, which Ryuko's ERUS INATUMA
            # AIR clears instead (PCs 1541, 1568–1571).
            "inatuma", "airInatuma",
            # Yo's: clears variable 14 before 8 and 5, not after.
            "vanish",
        },
        # Results: 勝ち (61) calls Demo Stand (29) once (PC 681), cues its
        # sound (PC 685) and holds image 330 (PC 688). The draw calls 29 once
        # (PC 769) and holds image 382 (PC 773). The darkening panel, image
        # 1009 (action 41). The Vs. intro: 開始時 (31) jumps to 開始時 BR (33)
        # for global 3 = 0 (PC 324), which rolls rand % 3 > 1 (PC 360), then
        # shows its 50-tick display, as KGT 13 holds global 14 at 10 (PC 361),
        # spawns OP super Charge (37, PC 364) and jumps to Round 1 (34) + 3 (PC
        # 366); the win plays flattened. The roll's other third, after its own
        # 50-tick display (PC 368), hops through op2 (44, PC 372).
        actions=dict(win=61, winStand=29, draw=68, black=41),
        flat={"win"},
        # 2001: the HUD face action 76 shows (PC 817); 258: *name (69, PC 777).
        image_ids={2001, 258},
    ),
    "sakuya": dict(
        source=("14 SAKUYA", "4474d8d055471c7361513fcd30c522a983972554ea10124fa715b3193596bf17"),
        neutral={"idle": 1, "walk": 2, "backwalk": 3, "jump": 4, "land": 10,  # PC 64
                 "crouchEnter": 21, "crouch": 22, "stand": 23, "turn": 26, "crouchTurn": 27},
        twins=SAKUYA_TWINS,
        # Beside the op 0x1f on her counter's variable 4 each opens with
        # (counter_records), which the match plays:
        differ={
            # KAY's: Kiki's Hit Up within 10 ticks (PC 2330), no op 0x1e
            # window where Ryuko's opens one for COUNTER HIT, and no clearing
            # of variable 14.
            "guard", "crouchGuard", "blockHeavy", "crouchBlockHeavy", "blockStop", "crouchBlockStop",
            "blockRapid", "crouchBlockRapid", "timeStopGuard", "crouchTimeStopGuard",
            # Ryuko's, without clearing variable 14.
            "airGuard", "airBlockHeavy", "airBlockRapid", "airTimeStopGuard",
            # Ryuko's, also clearing variable 1 (PC 903); HISA Down Down also
            # clears 6, 3, 1 and 14 (PCs 1941–1944), which their clips play.
            "airHit", "slamBounce",
            # Rand % 4 > 1 (PC 932) to Ryuko's rand % 6 > 2, or no op 0x20.
            "hitHeavy", "airHitHeavy", "jumpHit", "uppercut", "dragonFireball", "liftUp", "chainPull",
            # Chung's rand % 3 > 1.
            "launchAway", "tatumakiIn", "tatumakiOut", "flySideWall",
            # Kiki's raw vx −800 (PC 1938), with Ryuko's order of op 0x15 and
            # op 0x1a.
            "launchDown",
            # Its op 0x1f's r[7:9] (PC 1068), which a test doesn't read
            # (0x4138d1).
            "launchUp",
            # Op 0x01 before op 0x02, as ANMC P's.
            "grabbed",
            # Zoma's KO tests and KO DOWN, but for their op 0x1f's r[6:9];
            # Zoma's shock, which doesn't set variable 6.
            "ko", "down", "shock",
            # Zoma's.
            "rushAirHit", "airStun", "chuckToss", "flySide", "twistSide",
            # Op 0x16 after clearing the variables, which Ryuko's ERUS INATUMA
            # AIR clears instead (PCs 1541, 1568–1571).
            "inatuma", "airInatuma",
            # Yo's: clears variable 14 before 8 and 5, not after.
            "vanish",
            # Her own copies of hit heavy, BEAM Stand and HISA (129, 128,
            # 130), clearing variable 4, where Ryuko's jump to hers. FB gives
            # the striker 10 power (PC 1634) and FBH 13 (PC 1671), as Ryuko's
            # 10 and HISA's 3 do. FBB has no roll (PCs 1611–1632) and FBH no
            # sound, where her BEAM Stand rolls (PC 1105) and HISA cries (PC
            # 1054); the match plays the copies (`copies`).
            "fb", "fbb", "fbh",
        },
        # Responses 69 and 70 enter her UNCOUNTER DOWN and Air Fire (139,
        # 140), copies of DOWN and J Att that clear variable 4 where those
        # test it, as Giant's (126, 127), which the match plays as copies.
        aliases={139: 79, 140: 77},
        # Results: 勝ち (69) calls STAND DEMO (31) once (PC 683) and holds image
        # 436 (PC 692). The draw calls 31 once (PC 796) and holds image 444 (PC
        # 800). The darkening panel, image 1009 (action 55). The Vs. intro: 開始時
        # (36) jumps to 開始時 BR (39) for global 3 = 0 (PC 338), which rolls rand
        # % 4 > 1 (PC 380), then skips its display for global 14 = 0 (PC 381),
        # tested on the first tick before KGT 13 sets it, spawns Black (55) and
        # OP super Charge (51, PCs 383–384) and jumps to Round 1 (40) + 3 (PC
        # 386), or to Random OP3 (45, PC 380), and Round 1's roll enters RANDOM
        # OP1 (41, PC 403); the win plays flattened, and its roll into random
        # win2 (70, PC 686) rolls in the match (resultScripts).
        actions=dict(win=69, winStand=31, draw=78, black=55),
        flat={"win"},
        # 2000–2002 and 2006: the HUD faces action 87 shows, cycling in EX
        # mode (PCs 847–861), as G Suneo's; 445: *name (79, PC 805).
        image_ids={2000, 2001, 2002, 2006, 445},
    ),
    "alex": dict(
        source=("15 ALEX", "25e528f608bc1d1bfcc735ff4536c21e1fca67473c27d5ef9e3c4642792341ec"),
        neutral={"idle": 1, "walk": 2, "backwalk": 3, "jump": 4, "land": 9,  # PC 59
                 "crouchEnter": 17, "crouch": 18, "stand": 19, "turn": 22, "crouchTurn": 23},
        twins=ALEX_TWINS,
        # Beside the op 0x1f on his counter's variable 4 each opens with
        # (counter_records), which the match plays:
        differ={
            # Giant's: Kiki's Hit Up within 10 ticks (PC 2223), and no op 0x1e
            # window where Ryuko's opens one for COUNTER HIT.
            "guard", "crouchGuard", "blockHeavy", "crouchBlockHeavy", "blockStop", "crouchBlockStop",
            "blockRapid", "crouchBlockRapid", "timeStopGuard", "crouchTimeStopGuard",
            # Ryuko's, without her op 0x15 adding 2 power (176 and 181 have
            # none), which the match keeps per fighter.
            "airBlockRapid", "airTimeStopGuard",
            # Chung's rand % 3 > 1 (PC 819) to Ryuko's rand % 6 > 2, or no op
            # 0x20; the heavy air hit also clears variable 5 (PC 851).
            "hitHeavy", "airHitHeavy", "tatumakiIn", "tatumakiOut", "launchAway", "flySideWall", "chainPull",
            # Clears variable 14 and 8 before 6, not after, with Chung's
            # variable 5 tests (> 7, then > 4), which the match plays.
            "jumpHit",
            # Kiki's raw vx −800 (PC 1848).
            "launchDown",
            # Op 0x01 before op 0x02, as ANMC P's.
            "grabbed",
            # KAY's: Zoma's KO tests (PC 619) and KO DOWN (PC 667), but for
            # their op 0x1f's r[6:9], which a test doesn't read (0x4138d1);
            # Zoma's shock, which doesn't set variable 6.
            "ko", "down", "shock",
            # Zoma's.
            "rushAirHit", "airStun", "chuckToss", "uppercut", "dragonFireball", "liftUp", "flySide", "twistSide",
            # Op 0x16 after clearing the variables, which Ryuko's ERUS INATUMA
            # AIR clears instead (PCs 1541, 1568–1571).
            "inatuma",
            # Yo's: clears variable 14 before 8 and 5, not after.
            "vanish",
            # His own copies of hit heavy, BEAM Stand and HISA (81, 90, 86),
            # clearing variable 4, where Ryuko's jump to hers. FB gives the
            # striker 10 power (PC 1384) and FBH 13 (PC 1447), as Ryuko's 10
            # and HISA's 3 do; FBB rolls rand % 3 > 1 (PC 1424), as BEAM Stand
            # does. FB has no roll and cues sound 33 (PC 1400), FBH 33 to
            # HISA's 30 (PC 1452), and their smoke spawns name the empty
            # ----smoke---- (399, PCs 1404, 1423, 1432), where hit heavy and
            # BEAM Stand puff SMOKE >> (400); the match plays the copies.
            "fb", "fbb", "fbh",
        },
        # Responses 69 and 70 enter his UNCOUNTER DOWN and Air Fire (128,
        # 129), copies of DOWN and J Att that clear variable 4 where those
        # test it, as Giant's (126, 127), which the match plays as copies.
        aliases={128: 79, 129: 77},
        # Results: 勝ち (59) calls DEMO stand (27) once (PC 576), rolls rand %
        # 3 > 1 for its sound (PC 589) and holds image 330 (PC 593). The draw
        # calls 27 once (PC 687) and holds image 332 (PC 689). The darkening
        # panel, image 1009 (action 45). The Vs. intro: 開始時 (30) jumps to
        # 開始時 BR (32) for global 3 = 0 (PC 287), which, as KGT 13 holds global
        # 14 at 10 (PC 325), spawns chicken (37, PC 327), shows image 323 for
        # 48 ticks (PC 328), spawns Black (45) and OP super Charge (41, PCs
        # 329–330) and jumps to Round 1 (33) + 4 (PC 332); the win plays
        # flattened, and its roll, which picks a sound, rolls in the match
        # (resultScripts).
        actions=dict(win=59, winStand=27, draw=67, black=45),
        flat={"win"},
        # 2000–2002 and 2006: the HUD faces action 75 shows, cycling in EX
        # mode (PCs 737–750), as G Suneo's; 362: *name (68, PC 694).
        image_ids={2000, 2001, 2002, 2006, 362},
    ),
    "sou": dict(
        source=("16 SOU", "69f63a7193b0fdb571793ac0e6da9f390261f448f5bda0e50ccfcfd5378ba3c2"),
        neutral={"idle": 1, "walk": 2, "backwalk": 3, "jump": 4, "land": 10,  # PC 64
                 "crouchEnter": 19, "crouch": 20, "stand": 21, "turn": 24, "crouchTurn": 25},
        twins=SOU_TWINS,
        differ={
            # Giant's: Kiki's Hit Up within 10 ticks (PC 2089), and no op 0x1e
            # window where Ryuko's opens one for COUNTER HIT.
            "guard", "crouchGuard", "blockHeavy", "crouchBlockHeavy", "blockStop", "crouchBlockStop",
            "blockRapid", "crouchBlockRapid", "timeStopGuard", "crouchTimeStopGuard",
            # SAKUYA's rand % 4 > 1 (PC 871) to Ryuko's rand % 6 > 2, or no op
            # 0x20, where J Att rolls too.
            "hitHeavy", "airHitHeavy", "jumpHit", "uppercut", "dragonFireball", "liftUp", "chainPull",
            # Chung's rand % 3 > 1.
            "launchAway", "tatumakiIn", "tatumakiOut", "flySideWall",
            # Kiki's raw vx −800 (PC 1725).
            "launchDown",
            # Its variable 8 test's r[7:9] (PC 998), which a test doesn't read
            # (0x4138d1), then clearing variable 8 (PC 999).
            "launchUp",
            # Op 0x01 before op 0x02, as ANMC P's.
            "grabbed",
            # KAY's: Zoma's KO tests and KO DOWN, but for their op 0x1f's
            # r[6:9], which a test doesn't read (0x4138d1); Zoma's shock, which
            # doesn't set variable 6.
            "ko", "down", "shock",
            # Kiki's: doesn't clear variable 6.
            "lose",
            # Zoma's.
            "rushAirHit", "airStun", "chuckToss", "flySide", "twistSide",
            # Op 0x16 after clearing the variables, which Ryuko's ERUS INATUMA
            # AIR clears instead (PCs 1541, 1568–1571).
            "inatuma", "airInatuma",
            # Yo's: clears variable 14 before 8 and 5, not after.
            "vanish",
        },
        # Results: 勝ち (62) calls DEMO stand (29) once (PC 643) and holds
        # image 310 (PC 650). The draw calls 29 once (PC 734) and holds image
        # 318 (PC 743). The darkening panel, image 1009 (action 47). The Vs.
        # intro: 開始時 (34) jumps to 開始時 BR (36) for global 3 = 0 (PC 354),
        # which, as KGT 13 holds global 14 at 10 (PC 392), rises (PC 393),
        # stops on image 306 for 50 ticks (PCs 395–396), spawns Black (47) and
        # OP super Charge (43, PCs 397–398), then jumps to Round 1 (37) + 5 (PC
        # 400), which falls (PC 410) and lands into 37 + 10 (slot 1, PC 409);
        # the win plays flattened. The win's roll, to RANDOM WIN (48, PC 644),
        # rolls in the match (resultScripts).
        actions=dict(win=62, winStand=29, draw=70, black=47),
        flat={"win"},
        # 2000–2002: the HUD faces action 79 shows, cycling in EX mode (PCs
        # 788–806), as Ryuko's; 329: *name (71, PC 748).
        image_ids={2000, 2001, 2002, 329},
    ),
    "hiso": dict(
        source=("17 HISO", "0f9801b0768ef197bd913b68ffe92ce1b9edfc98ef6a959f3feaae8d0255e885"),
        neutral={"idle": 1, "walk": 2, "backwalk": 3, "jump": 4, "land": 9,  # PC 52
                 "crouchEnter": 17, "crouch": 18, "stand": 19, "turn": 22, "crouchTurn": 23},
        twins=HISO_TWINS,
        # Beside the op 0x1f on his counter's variable 4 each opens with
        # (counter_records), which the match plays:
        differ={
            # Giant's, but one 20-tick display (PC 2208) for his two tens, so
            # the last Hit Up check comes at 28 (PC 2209), not 18.
            "guard", "crouchGuard",
            # Giant's: Kiki's Hit Up within 10 ticks, and no op 0x1e window
            # where Ryuko's opens one for COUNTER HIT.
            "blockHeavy", "crouchBlockHeavy", "blockStop", "crouchBlockStop", "blockRapid", "crouchBlockRapid",
            "timeStopGuard", "crouchTimeStopGuard",
            # SAKUYA's rand % 4 > 1 (PC 804) to Ryuko's rand % 6 > 2, or no op
            # 0x20; J Att clears global 13 where hers clears variable 14 (PC
            # 841), and the Tatumakis roll after their op 0x01 (PCs 1241–1242),
            # which the match's launch doesn't read.
            "hitHeavy", "airHitHeavy", "jumpHit", "uppercut", "dragonFireball", "liftUp", "chainPull",
            "tatumakiIn", "tatumakiOut",
            # Chung's rand % 3 > 1.
            "launchAway", "flySideWall",
            # Kiki's raw vx −800 (PC 1814).
            "launchDown",
            # Its op 0x1f's r[7:9] (PC 934), which a test doesn't read
            # (0x4138d1), as SAKUYA's.
            "launchUp",
            # Op 0x01 before op 0x02 (PCs 1892–1893), as ANMC P's.
            "grabbed",
            # Ryuko's, then clearing variable 0 and global 13 (PCs 2163–2164,
            # 2181–2182), which no script tests.
            "knockdown", "bounceDown",
            # KAY's: Zoma's KO tests and KO DOWN, but for their op 0x1f's
            # r[6:9], which a test doesn't read (0x4138d1); Zoma's shock, which
            # doesn't set variable 6.
            "ko", "down", "shock",
            # Zoma's, but rambu AIR's roll only skips its sound (PC 1781).
            "rushAirHit",
            # Zoma's.
            "airStun", "chuckToss", "flySide", "twistSide",
            # Op 0x16 after clearing the variables, which Ryuko's ERUS INATUMA
            # AIR clears instead (PCs 1541, 1568–1571).
            "inatuma",
            # Yo's: clears variable 14 before 8 and 5, not after.
            "vanish",
            # His own copies of hit heavy, BEAM Stand and HISA (81, 90, 86),
            # clearing variable 4, where Ryuko's jump to hers. FB gives the
            # striker 10 power (PC 1479) and FBH 13 (PC 1515), as Ryuko's 10
            # and HISA's 3 do; FBB rolls rand % 3 > 1 (PC 1544), as BEAM Stand
            # does. FB has no roll and its smoke spawns name the empty
            # ----smoke---- (389, PCs 1499, 1502), where hit heavy puffs SMOKE
            # >> (390), as ALEX's; the match plays the copies.
            "fb", "fbb", "fbh",
        },
        # Responses 69 and 70 enter his UNCOUNTER DOWN and Air Fire (127,
        # 128), copies of DOWN and J Att that clear variable 4 where those
        # test it, as Giant's (126, 127), which the match plays as copies.
        aliases={127: 79, 128: 77},
        # Results: 勝ち (58) holds image 436 (PC 603), spawning *WIN OBJ1 and
        # 2 (43, 44, PCs 597, 602). The draw calls Stand Demo (27) once (PC
        # 686) and holds image 201 (PC 688). Each first enters DEMO air (28)
        # while airborne (op 0x16, PCs 584, 685); the match lands winners
        # first. The darkening panel, image 1009 (action 42). The Vs. intro:
        # 開始時 (30) jumps to 開始時 BR (32) for global 3 = 0 (PC 294), which
        # shows its 50-tick display, as KGT 13 holds global 14 at 10 (PC 330),
        # spawns Black (42) and OP super Charge (38, PCs 332–333) and jumps to
        # Round 1 (33) + 2 (PC 335); the win plays flattened.
        actions=dict(win=58, winStand=27, draw=65, black=42),
        flat={"win"},
        # 2001: the HUD face action 76 shows (PC 736), as DIDO's; 445: *name
        # (66, PC 693).
        image_ids={2001, 445},
    ),
    "erus": dict(
        source=("18 ERUS", "4f1bbeaa88b1e94504bbeb655ddf06f122959b04fe0da0f59964cf4529d6b071"),
        neutral={"idle": 1, "walk": 2, "backwalk": 3, "jump": 4, "land": 9,  # PC 49
                 "crouchEnter": 18, "crouch": 19, "stand": 20, "turn": 23, "crouchTurn": 24},
        twins=ERUS_TWINS,
        # Beside the op 0x1f records on her counter's variable 4 and her Book's
        # variable 2 each opens with (counter_records), which the match plays:
        differ={
            # Giant's: Kiki's Hit Up within 10 ticks (PC 2169), and no op 0x1e
            # window where Ryuko's opens one for COUNTER HIT.
            "guard", "crouchGuard", "blockHeavy", "crouchBlockHeavy", "blockRapid", "crouchBlockRapid",
            "timeStopGuard", "crouchTimeStopGuard",
            # Giant's, but with no op 0x15, so they add her no power
            # (OWN_REACTION_POWER).
            "blockStop", "crouchBlockStop",
            # No op 0x20 where Ryuko's rolls rand % 6 > 2: Chung's HISA, Zoma's
            # chuck toss, SIN's Chain pull back, and a hit heavy no one else's
            # lacks it in.
            "hitHeavy", "launchAway", "chuckToss", "chainPull",
            # SAKUYA's rand % 4 > 1 (PCs 860, 882); the sweep's (PC 923) skips
            # its sound and first two displays; the Tatumakis roll after their
            # op 0x01 (PCs 1261, 1284), which the match's launch doesn't read,
            # as HISO's.
            "airHitHeavy", "jumpHit", "sweep", "tatumakiIn", "tatumakiOut",
            # Zoma's rand % 3 > 1 (PCs 1203, 1836, 1860).
            "uppercut", "dragonFireball", "liftUp",
            # Chung's 1002-tick wait (PC 1186).
            "flySideWall",
            # Kiki's raw vx −800 (PC 1804).
            "launchDown",
            # Its op 0x1f's r[7:9] (PC 962), which a test doesn't read
            # (0x4138d1), as SAKUYA's.
            "launchUp",
            # ANMC P's op 0x01 before op 0x02, but clearing variable 14 first
            # (PC 1872).
            "grabbed",
            # Zoma's, but for the KO's op 0x1f adds' r[9:11] (PCs 635, 639),
            # which an add without a compare doesn't read (0x413921).
            "ko",
            # Zoma's.
            "down", "shock", "airStun", "flySide", "twistSide", "inatuma", "airInatuma",
            # Zoma's, but one 25-tick display (PC 1779) where his has 20.
            "rushAirHit",
            # Ryuko's, also clearing variable 7 (PC 618).
            "lose",
            # Yo's: clears variable 14 before 8 and 5, not after.
            "vanish",
            # HISO's and ALEX's: copies of hit heavy, BEAM Stand and HISA.
            "fb", "fbb", "fbh",
        },
        # Responses 69 and 70 enter her UNCOUNTER DOWN and Air Fire (128,
        # 129), as HISO's, played as copies.
        aliases={128: 79, 129: 77},
        # Results: 勝ち (60) calls stand demo (28) once (PC 603) and holds
        # image 350 (PCs 612–613), spawning SMOKE DASH >> (558, PC 609). The
        # draw calls 28 once (PC 694). Each first enters DEMO air (29) while
        # airborne (op 0x16, PCs 602, 693). The darkening panel, image 1009
        # (action 45). The Vs. intro: 開始時 (31) jumps to 開始時 BR (34) for
        # global 3 = 0 (PC 294), which for global 14 = 0 (PC 336), tested on
        # the first tick before KGT 13 sets it, jumps past its display (PC 344)
        # to spawn Black (45) and OP super Charge (41, PCs 340–341), then to
        # Round 1 (35) + 3 (PC 343); the win plays flattened, and its roll, to
        # Random WIN (46, PC 604), rolls in the match (resultScripts), as does
        # the draw's hop (PCs 701–707).
        actions=dict(win=60, winStand=28, draw=67, black=45),
        flat={"win"},
        # 2000–2002: the HUD faces action 77 shows, cycling in EX mode (PCs
        # 757–773), as SOU's; 366: *name (68, PC 714).
        image_ids={2000, 2001, 2002, 366},
    ),
    "feng": dict(
        source=("19 OS FENG", "04612f2ce70fdfd030c85024cc5aa1946c5e78e5e40b6a41b4bbe57c08f6fc0f"),
        neutral={"idle": 1, "walk": 2, "backwalk": 3, "jump": 4, "land": 10,  # PC 66
                 "crouchEnter": 18, "crouch": 19, "stand": 20, "turn": 23, "crouchTurn": 24},
        twins=FENG_TWINS,
        differ={
            # Giant's: Kiki's Hit Up within 10 ticks (PC 2139) for COUNTER HIT
            # (190), and no op 0x1e window where Ryuko's opens one.
            "guard", "crouchGuard", "blockHeavy", "crouchBlockHeavy", "blockRapid", "crouchBlockRapid",
            "timeStopGuard", "crouchTimeStopGuard", "crouchBlockStop",
            # Giant's, but no Hit Up check before its last display (PC 2277).
            "blockStop",
            # rand % 6 > 1 (PCs 965, 989, 1048), where Ryuko's rolls rand % 6
            # > 2 or her sweep has no roll; each skips the voice.
            "hitHeavy", "airHitHeavy", "sweep",
            # No op 0x20 where Ryuko's rolls rand % 6 > 2: Chung's HISA,
            # Kiki's uppercut family, SIN's Chain pull back, and Tatumakis no
            # one else's lacks it in.
            "launchAway", "uppercut", "dragonFireball", "liftUp", "chainPull", "tatumakiIn", "tatumakiOut",
            # Chung's 1002-tick wait (PC 1301).
            "flySideWall",
            # Kiki's raw vx −800 (PC 1794).
            "launchDown",
            # Its op 0x1f's r[7:9] (PC 1085), which a test doesn't read
            # (0x4138d1), as SAKUYA's.
            "launchUp",
            # Op 0x01 before op 0x02 (PC 1864), as ANMC P's.
            "grabbed",
            # KAY's: Zoma's KO tests and KO DOWN, but for their op 0x1f's
            # r[6:9], which a test doesn't read (0x4138d1); Zoma's shock.
            "ko", "down", "shock",
            # Kiki's, but its test of global 0 for make hikari (72) reads > 9
            # (PC 740) for Ryuko's == 10.
            "lose",
            # Zoma's.
            "rushAirHit", "airStun", "chuckToss", "flySide", "twistSide",
            # Op 0x16 after clearing the variables, which Ryuko's ERUS INATUMA
            # AIR clears instead (PCs 1541, 1568–1571).
            "inatuma", "airInatuma",
            # Yo's: clears variable 14 before 8 and 5, not after.
            "vanish",
        },
        # Results: 勝ち (67) calls Demo stand (28) once (PC 724) and holds
        # image 431 (PC 734), spawning WIn obj (53, PC 728). The draw calls 28
        # once (PC 821) and fades out to the blank 8191 (PCs 831–839). Each
        # first enters DEMO air (30) while airborne (op 0x16, PCs 723, 820).
        # The darkening panel, image 1009 (action 51). The Vs. intro: 開始時
        # (32) jumps to 開始時 BR (34) for global 3 = 0 (PC 322), which rolls
        # rand % 3 > 1 (PC 360), then shows its 50-tick display, as KGT 13
        # holds global 14 at 10 (PC 361), spawns Black (51) and OP super Charge
        # (47, PCs 363–364) and jumps to Round 1 (35) + 3 (PC 366); the win
        # plays flattened. The roll's other third first calls 44 twice (PC
        # 368), as its own global 14 = 0 test (PC 367) fails too, then runs
        # through OP2 (43, PC 372).
        actions=dict(win=67, winStand=28, draw=75, black=51),
        flat={"win"},
        # 2000–2002 and 2006: the HUD faces action 85 shows, cycling in EX
        # mode (PCs 884–901), as G Suneo's; 449: *name (76, PC 843).
        image_ids={2000, 2001, 2002, 2006, 449},
    ),
    "sean": dict(
        source=("20 SEAN", "6159ec1d8d87f36e2a90443b7ec51c63e26ac30e6effd780704210ce7c8a69da"),
        neutral={"idle": 1, "walk": 2, "backwalk": 3, "jump": 4, "land": 10,  # PC 45
                 "crouchEnter": 19, "crouch": 20, "stand": 21, "turn": 24, "crouchTurn": 25},
        twins=SEAN_TWINS,
        differ={
            # KAY's: Kiki's Hit Up within 10 ticks (PC 2215), no op 0x1e
            # window where Ryuko's opens one for COUNTER HIT, and no clearing
            # of variable 14.
            "guard", "crouchGuard", "blockHeavy", "crouchBlockHeavy", "blockStop", "crouchBlockStop",
            "blockRapid", "crouchBlockRapid", "timeStopGuard", "crouchTimeStopGuard",
            # SAKUYA's: Ryuko's, without clearing variable 14.
            "airGuard", "airBlockHeavy", "airBlockRapid", "airTimeStopGuard",
            # OS FENG's rand % 6 > 1 (PCs 830, 858, 927), where Ryuko's rolls
            # rand % 6 > 2 or her sweep has none; each skips the voice.
            "hitHeavy", "airHitHeavy", "sweep",
            # Rand % 6 > 1 (PC 883), where Ryuko's has none, to 82 + 25 (PC
            # 889): past the voice, the first three displays and the smoke;
            # it clears variable 14 before 8, not after.
            "jumpHit",
            # OS FENG's: no op 0x20 where Ryuko's rolls rand % 6 > 2.
            "launchAway", "uppercut", "dragonFireball", "liftUp", "chainPull", "tatumakiIn", "tatumakiOut",
            # Chung's 1002-tick wait (PC 1212).
            "flySideWall",
            # Kiki's raw vx −800 (PC 1811).
            "launchDown",
            # Its op 0x1f's r[7:9] (PC 972), which a test doesn't read
            # (0x4138d1), as SAKUYA's.
            "launchUp",
            # Op 0x01 before op 0x02 (PC 1891), as ANMC P's.
            "grabbed",
            # KAY's: Zoma's KO tests (PC 638) and KO DOWN (PC 686), but for
            # their op 0x1f's r[6:9], which a test doesn't read (0x4138d1);
            # Zoma's shock.
            "ko", "down", "shock",
            # Zoma's.
            "rushAirHit", "airStun", "chuckToss", "flySide", "twistSide",
            # Op 0x16 after clearing the variables, which Ryuko's ERUS INATUMA
            # AIR clears instead (PCs 1541, 1568–1571).
            "inatuma", "airInatuma",
            # Yo's: clears variable 14 before 8 and 5, not after.
            "vanish",
            # Sets variable 5, which J Att counts (PCs 874–876), to 10 where
            # Ryuko's clears it (PC 1964), which the match plays.
            "musicAttack",
            # Clears variables 6, 8, 5 and 14 first (PCs 1616–1619), as his
            # ground form does (PCs 1589–1592) and Ryuko's air form doesn't.
            "airHisoStop",
        },
        # Results: 勝ち (59) calls STAND DEMO (29) once (PC 617), then shows
        # image 122 and loops PCs 621–622 (PC 623); the draw calls 29 once
        # (PC 706), spawns *eff SCC hit2 (261, PC 707) and, after image 116,
        # holds the blank 8191 (PCs 709–711). Each first enters DEMO air (30)
        # while airborne (op 0x16, PCs 616, 705). The darkening panel, image
        # 1009 (action 45). The Vs. intro: 開始時 (33) jumps to 開始時 BR (35)
        # for global 3 = 0 (PC 330), which rises (PC 367) and, as KGT 13 holds
        # global 14 at 10 (PC 369), stops there for its 50-tick display (PCs
        # 370–371), spawns Black (45) and OP super Charge (41, PCs 372–373),
        # then jumps to Round 1 (36) + 5 (PC 375), which falls (PC 391) and
        # lands into 36 + 15 (slot 1, PC 390).
        actions=dict(win=59, winStand=29, winLoop=(59, 6), draw=66, black=45),
        # 2001: the HUD face action 75 shows (PC 756); 247: *name (67, PC 715).
        image_ids={2001, 247},
    ),
    "gon": dict(
        source=("21 GON", "9bf383984a5a242cad631ddabd87bd6afe76590105f3cfa8baa911bf60f20126"),
        neutral={"idle": 1, "walk": 2, "backwalk": 3, "jump": 6, "land": 12,  # PC 80
                 "crouchEnter": 21, "crouch": 22, "stand": 23, "turn": 26, "crouchTurn": 27},
        twins=GON_TWINS,
        # Beside the op 0x1f records on his counters' variable 4 each opens
        # with (counter_records), which the match plays:
        differ={
            # Giant's: Kiki's Hit Up within 10 ticks (PC 2275), and no op 0x1e
            # window where Ryuko's opens one for COUNTER HIT.
            "guard", "crouchGuard", "blockHeavy", "crouchBlockHeavy", "blockStop", "crouchBlockStop",
            "blockRapid", "crouchBlockRapid", "timeStopGuard", "crouchTimeStopGuard",
            # SAKUYA's: Ryuko's, without clearing variable 14.
            "airBlockHeavy",
            # SAKUYA's rand % 4 > 1 (PCs 964, 989, 1338, 1958, 1981) to
            # Ryuko's rand % 6 > 2; the sweep's (PC 1054), where Ryuko's has
            # none, as ERUS's.
            "hitHeavy", "airHitHeavy", "uppercut", "dragonFireball", "liftUp", "sweep",
            # Rand % 4 > 1 (PC 1012), where Ryuko's has none, to 91 + 19, past
            # its voice; it clears variable 14 before 8 (PC 1001), not after.
            "jumpHit",
            # No op 0x20 where Ryuko's rolls rand % 6 > 2: Chung's HISA, Zoma's
            # chuck toss, SIN's Chain pull back and OS FENG's Tatumakis.
            "launchAway", "chuckToss", "chainPull", "tatumakiIn", "tatumakiOut",
            # Chung's 1002-tick wait (PC 1320).
            "flySideWall",
            # Kiki's raw vx −800 (PC 1927).
            "launchDown",
            # Its op 0x1f's r[7:9] (PC 1095), which a test doesn't read
            # (0x4138d1), as SAKUYA's.
            "launchUp",
            # Op 0x01 before op 0x02 (PC 1999), as ANMC P's.
            "grabbed",
            # 5, 15 and 10 ticks (PCs 2229–2231) to Ryuko's three tens.
            "getUp",
            # KAY's: Zoma's KO tests (PC 749) and KO DOWN (PC 797), but for
            # their op 0x1f's r[6:9], which a test doesn't read (0x4138d1);
            # Zoma's shock.
            "ko", "down", "shock",
            # Clears variable 6 before 14 (PC 740), not after.
            "lose",
            # Zoma's.
            "rushAirHit", "airStun", "flySide", "twistSide",
            # Op 0x16 after clearing the variables, which Ryuko's ERUS INATUMA
            # AIR clears instead (PCs 1541, 1568–1571).
            "inatuma", "airInatuma",
            # Yo's: clears variable 14 before 8 and 5, not after.
            "vanish",
            # HISO's and ALEX's: copies of hit heavy, BEAM Stand and HISA.
            "fb", "fbb", "fbh",
        },
        # Responses 69 and 70 enter his UNCOUNTER DOWN and Air Fire (134,
        # 135), as HISO's, played as copies.
        aliases={134: 79, 135: 77},
        # Results: 勝ち (65) calls Stand DEMO (31) once (PC 694), shows image 619
        # and loops images 620–623 (PCs 699–707), spawning win word (51, PC
        # 695) and *eff WIN (50, PC 698). The draw calls 31 once (PC 817) and
        # holds image 653 (PCs 837–838). Each first enters DEMO air (33) while
        # airborne (op 0x16, PCs 692, 816). The darkening panel, Black (48).
        # The Vs. intro: 開始時 (36) jumps to 開始時 BR (38) for global 3 = 0 (PC
        # 395), which shows its 50-tick display, as KGT 13 holds global 14 at
        # 10 (PC 433), spawns Black (48) and OP super Charge (44, PCs 435–436)
        # and jumps to Round 1 (39) + 2 (PC 438), which leaps (PC 452) and
        # lands into 39 + 25 (slot 1, PC 451), with a roll (PC 456) that picks
        # its voice. The win's roll, to RANDOM WIN (68, PC 693), rolls in the
        # match (resultScripts).
        actions=dict(win=65, winStand=31, winLoop=(65, 8), draw=75, black=48),
        # 2000–2002 and 2006: the HUD faces action 82 shows, cycling in EX
        # mode (PCs 884–897), as OS FENG's; 654: *name (76, PC 842).
        image_ids={2000, 2001, 2002, 2006, 654},
    ),
    "kate": dict(
        source=("22 KATE", "39aced37d9b563fe66eb505c0c4e52dcaea904b7bc79df320a9ff1879fda956f"),
        neutral={"idle": 1, "walk": 2, "backwalk": 3, "jump": 4, "land": 9,  # PC 53
                 "crouchEnter": 17, "crouch": 18, "stand": 19, "turn": 22, "crouchTurn": 23},
        twins=KATE_TWINS,
        # Her hit reactions also clear variable 1 (PCs 772, 794, ...), which
        # her arrows set to 100 for EN slash (PCs 3833, 3994) and the double
        # jumps and air dashes to 10 and 20 (PCs 115, 192). The match plays
        # only a reaction's counter_records; nothing reads 100 outside EN
        # slash start, which clears it first (PC 3870), and landing clears it
        # (0x411810) before her air normals test 10 or 20 again. Beside that
        # and the op 0x1f on her counter's variable 4 each opens with
        # (counter_records), which the match plays:
        differ={
            # Ryuko's.
            "hit", "airHit", "drillDown", "dstToss", "twist", "hitPull", "hitRapid", "airHitRapid", "fly", "stun",
            "fireLaunch", "gonMiss", "chuckUp", "twistSideHit", "icePunch", "airIcePunch", "hisoStop", "chuckYo",
            # KAY's: Kiki's Hit Up within 10 ticks (PC 2256), no op 0x1e
            # window where Ryuko's opens one for COUNTER HIT, and no clearing
            # of variable 14.
            "guard", "crouchGuard", "blockHeavy", "crouchBlockHeavy", "blockStop", "crouchBlockStop",
            "blockRapid", "crouchBlockRapid", "timeStopGuard", "crouchTimeStopGuard",
            # SAKUYA's: Ryuko's, without clearing variable 14.
            "airGuard", "airBlockHeavy", "airBlockRapid", "airTimeStopGuard",
            # No op 0x20 where Ryuko's rolls rand % 6 > 2: ERUS's hit heavy,
            # SIN's heavy air hit, Chung's HISA, Zoma's chuck toss and OS
            # FENG's uppercut family, Tatumakis and Chain pull back.
            "hitHeavy", "airHitHeavy", "launchAway", "chuckToss", "uppercut", "dragonFireball", "liftUp",
            "tatumakiIn", "tatumakiOut", "chainPull",
            # SIN's: rand % 3 > 1 (PC 913), where Ryuko's has none, to skip its
            # sound.
            "sweep",
            # Clears variable 14 before 8 (PC 861), not after.
            "jumpHit",
            # Chung's 1002-tick wait (PC 1190).
            "flySideWall",
            # Kiki's raw vx −800 (PC 1851).
            "launchDown",
            # Its op 0x1f's r[7:9] (PC 956), which a test doesn't read
            # (0x4138d1), as SAKUYA's.
            "launchUp",
            # Op 0x01 before op 0x02 (PC 1928), as ANMC P's.
            "grabbed",
            # KAY's: Zoma's KO tests (PC 636) and KO DOWN (PC 684), but for
            # their op 0x1f's r[6:9], which a test doesn't read (0x4138d1);
            # Zoma's shock.
            "ko", "down", "shock",
            # Zoma's.
            "rushAirHit", "airStun", "flySide", "twistSide",
            # Op 0x16 after clearing the variables, which Ryuko's ERUS INATUMA
            # AIR clears instead (PCs 1541, 1568–1571).
            "inatuma", "airInatuma",
            # Yo's: clears variable 14 before 8 and 5, not after.
            "vanish",
            # Sets variable 5, which J Att counts (PCs 863–865), to 10 (PC
            # 2001) where Ryuko's clears it, as SEAN's, which the match plays.
            "musicAttack",
            # ERUS's: Ryuko's, also clearing variable 7 (PC 627).
            "lose",
            # HISO's and ALEX's: copies of hit heavy, BEAM Stand and HISA.
            "fb", "fbb", "fbh",
        },
        # Responses 69 and 70 enter her UNCOUNTER DOWN and Air Fire (127,
        # 128), as HISO's, played as copies.
        aliases={127: 79, 128: 77},
        # Results: 勝ち (58) calls sTAND demo (27) twice (PC 602), shows
        # images 130 and 265 and loops images 265 and 266 (PCs 618–620); the
        # draw calls 27 once (PC 704) and holds image 267 (PC 707). Each first
        # enters DEMO air (28) while airborne (op 0x16, PCs 601, 703). The
        # darkening panel, Black (42). The Vs. intro: 開始時 (30) jumps to
        # 開始時 BR (32) for global 3 = 0 (PC 297), which shows its 50-tick
        # display, as KGT 13 holds global 14 at 10 (PC 333), spawns Black (42)
        # and OP super Charge (38, PCs 335–336) and jumps to Round 1 (33) + 2
        # (PC 338), which calls sTAND demo once (PC 353). The win's roll, to
        # RANDOM WIN (44, PC 603), and its second (PC 613), which only picks
        # its voice, roll in the match (resultScripts).
        actions=dict(win=58, winStand=27, winLoop=(58, 18), draw=65, black=42),
        # 2001: the HUD face action 76 shows (PC 754), as HISO's; 276: *name
        # (66, PC 711).
        image_ids={2001, 276},
    ),
    "remu": dict(
        source=("23 REMU", "94c8d6d438ccc2219c3c43e62aef6ed707865014a0c73494f0177aa8adc0ba28"),
        neutral={"idle": 1, "walk": 2, "backwalk": 3, "jump": 4, "land": 9,  # PC 51
                 "crouchEnter": 20, "crouch": 21, "stand": 22, "turn": 25, "crouchTurn": 26},
        twins=REMU_TWINS,
        # Beside the op 0x1f on MINAMI's variable 4 each opens with
        # (counter_records), which the match plays:
        differ={
            # Giant's: Kiki's Hit Up within 10 ticks (PC 2207), and no op 0x1e
            # window where Ryuko's opens one for COUNTER HIT.
            "guard", "crouchGuard", "blockHeavy", "crouchBlockHeavy", "blockStop", "crouchBlockStop",
            "blockRapid", "crouchBlockRapid", "timeStopGuard", "crouchTimeStopGuard",
            # SAKUYA's rand % 4 > 1 (PCs 857, 882) to Ryuko's rand % 6 > 2.
            "hitHeavy", "airHitHeavy",
            # Rand % 5 > 1 (PCs 1224, 1868, 1892) to Ryuko's rand % 6 > 2.
            "uppercut", "dragonFireball", "liftUp",
            # Rand % 4 > 1 (PC 904), where Ryuko's has none, to 83 + 18, past
            # its voice, as SAKUYA's.
            "jumpHit",
            # No op 0x20 where Ryuko's rolls rand % 6 > 2: Chung's HISA, Zoma's
            # chuck toss, SIN's Chain pull back and OS FENG's Tatumakis.
            "launchAway", "chuckToss", "chainPull", "tatumakiIn", "tatumakiOut",
            # Chung's 1002-tick wait (PC 1207).
            "flySideWall",
            # Kiki's raw vx −800 (PC 1836).
            "launchDown",
            # Its op 0x1f's r[7:9] (PC 983), which a test doesn't read
            # (0x4138d1), as SAKUYA's.
            "launchUp",
            # Op 0x01 before op 0x02 (PC 1911), as ANMC P's.
            "grabbed",
            # Clear the supers' variable 14 (PCs 2166, 2184), which keeps
            # Black (46) darkening (PC 510), or tatsumaki's variable 6 and
            # variable 0 (PCs 2154–2155), where Ryuko's don't.
            "knockdown", "bounceDown", "getUp",
            # KAY's: Zoma's KO tests (PC 665), but for their op 0x1f's r[6:9],
            # which a test doesn't read (0x4138d1).
            "ko",
            # Ryuko's, without clearing variable 14.
            "lose",
            # Zoma's: KO DOWN (PC 713), shock, rush air hit, air stun, HISA
            # SIDE FLY and Chuck Twis side.
            "down", "shock", "rushAirHit", "airStun", "flySide", "twistSide",
            # Op 0x16 after clearing the variables, which Ryuko's ERUS INATUMA
            # AIR clears instead (PCs 1541, 1568–1571).
            "inatuma", "airInatuma",
            # Yo's: clears variable 14 before 8 and 5, not after.
            "vanish",
            # Sets variable 5, which J Att counts (PCs 895–897), to 10 (PC
            # 1980) where Ryuko's clears it, as SEAN's, without clearing
            # variable 14, which the match plays.
            "musicAttack",
            # HISO's and ALEX's: copies of hit heavy, BEAM Stand and HISA; FB
            # also rolls rand % 4 > 1 (PC 1655), as his hit heavy does.
            "fb", "fbb", "fbh",
        },
        # Responses 69 and 70 enter his UNCOUNTER DOWN and Air Fire (129,
        # 130), as HISO's, played as copies.
        aliases={129: 79, 130: 77},
        # Results: 勝ち (60) calls stand demo (30) twice (PC 647), shows image
        # 137, flies up at raw vy −1450 (PC 651) and loops image 138 (PCs
        # 652–653); the draw calls 30 once (PC 743), shows image 145, spawns
        # *eff time up (67, PC 746) and holds image 419 (PCs 747–748). Each
        # first enters DEMO air (31) while airborne (op 0x16, PCs 646, 742).
        # The darkening panel, Black (46). The Vs. intro: 開始時 (33) jumps
        # to 開始時 BR (35) for global 3 = 0 (PC 343), which, as KGT 13 holds
        # global 14 at 10 (PC 379), rises (PC 380), stops there through seven
        # calls of OP movie rp (40, PCs 382–383), spawns Black (46) and OP
        # super Charge (42, PCs 384–385) and jumps to Round 1 (36) + 5 (PC
        # 387), which calls OP movie rp (40) fifteen times (PCs 404–406) and
        # lands into 36 + 44 (slot 1, PC 430), with rolls (PCs 396, 399) that
        # pick its voice.
        actions=dict(win=60, winStand=30, winLoop=(60, 7), draw=68, black=46),
        # 2001: the HUD face action 76 shows (PC 792), as KATE's; 428: *name
        # (69, PC 752).
        image_ids={2001, 428},
    ),
    "rear": dict(
        source=("24 REAR", "2d3b726fb2c2804b6bcce075bc33de453fe27a8555bcd001bbeab973b33f484f"),
        neutral={"idle": 1, "walk": 2, "backwalk": 3, "jump": 4, "land": 10,  # PC 46
                 "crouchEnter": 19, "crouch": 20, "stand": 21, "turn": 24, "crouchTurn": 25},
        twins=REAR_TWINS,
        # KATE's, but none opens with a counter's test: his hit reactions also
        # clear variable 1 (PCs 743, 763, ...), which his clock sets to 100
        # for Evil EN3 (PC 4123) and the double jumps and air dashes to 10
        # and 20 (PCs 123, 216). Nothing reads 100 outside Evil EN3, whose
        # EVIL EN3 start clears it first (PC 4312), and landing clears it
        # (0x411810) before his air normals test 10 or 20 again. Beside that:
        differ={
            # Ryuko's.
            "hit", "airHit", "drillDown", "dstToss", "twist", "hitPull", "hitRapid", "airHitRapid", "fly", "stun",
            "fireLaunch", "gonMiss", "chuckUp", "twistSideHit", "icePunch", "airIcePunch", "hisoStop", "chuckYo",
            "jumpHit", "musicAttack",
            # KAY's: Kiki's Hit Up within 10 ticks (PC 2003) into COUNTER ATT
            # (179), which spends 100 power (PC 2322), no op 0x1e window where
            # Ryuko's opens one for COUNTER HIT, and no clearing of variable
            # 14.
            "guard", "crouchGuard", "blockHeavy", "crouchBlockHeavy", "blockStop", "crouchBlockStop",
            "blockRapid", "crouchBlockRapid", "timeStopGuard", "crouchTimeStopGuard",
            # SAKUYA's: Ryuko's, without clearing variable 14.
            "airGuard", "airBlockHeavy", "airBlockRapid", "airTimeStopGuard",
            # No op 0x20 where Ryuko's rolls rand % 6 > 2: ERUS's hit heavy,
            # SIN's heavy air hit, Chung's HISA, Zoma's chuck toss and OS
            # FENG's uppercut family, Tatumakis and Chain pull back.
            "hitHeavy", "airHitHeavy", "launchAway", "chuckToss", "uppercut", "dragonFireball", "liftUp",
            "tatumakiIn", "tatumakiOut", "chainPull",
            # ERUS's rand % 4 > 1 (PC 873), where Ryuko's has none, past its
            # voice.
            "sweep",
            # Chung's 1002-tick wait (PC 1134).
            "flySideWall",
            # Kiki's raw vx −800 (PC 1633).
            "launchDown",
            # Its op 0x1f's r[7:9] (PC 912), which a test doesn't read
            # (0x4138d1), as SAKUYA's.
            "launchUp",
            # Op 0x01 before op 0x02 (PC 1704), as ANMC P's.
            "grabbed",
            # KAY's: Zoma's KO tests (PC 610) and KO DOWN (PC 658), but for
            # their op 0x1f's r[6:9], which a test doesn't read (0x4138d1);
            # Zoma's shock.
            "ko", "down", "shock",
            # Zoma's.
            "rushAirHit", "airStun", "flySide", "twistSide",
            # Op 0x16 after clearing the variables (PC 1533), which Ryuko's
            # ERUS INATUMA AIR clears instead.
            "inatuma", "airInatuma",
            # Yo's: clears variable 14 before 8 and 5, not after.
            "vanish",
            # ERUS's: Ryuko's, also clearing variable 7 (PC 602).
            "lose",
            # Clear the supers' variable 14 (PCs 1955, 1972), where Ryuko's
            # don't.
            "knockdown", "bounceDown",
        },
        # Results: 勝ち (59) calls STAND DEMO (29) twice (PC 591), shows image
        # 383 and loops image 384 (PCs 595–596); the draw calls 29 twice (PC
        # 678), shows image 126 and holds image 386 (PCs 680–681). Each first
        # enters DEMO air (30) while airborne (op 0x16, PCs 590, 677). The
        # darkening panel, Black (45). The Vs. intro: 開始時 (31) jumps to
        # 開始時 BR (33) for global 3 = 0 (PC 299), which, as KGT 13 holds global
        # 14 at 10 (PC 336), rises unseen (PC 337), stops there for 43 ticks
        # (PCs 339–340), spawns Black (45) and OP super Charge (41, PCs
        # 341–342) and jumps to Round BR (36, PC 344), which glides in (PCs
        # 375, 380) and lands into 36 + 9 (slot 1, PC 374), calling STAND DEMO
        # twice (PC 386).
        actions=dict(win=59, winStand=29, winLoop=(59, 6), draw=66, black=45),
        # 2001: the HUD face action 75 shows (PC 726); 387: *name (67, PC
        # 685).
        image_ids={2001, 387},
    ),
    "gigi": dict(
        source=("25 GIGI", "32e47f30a981c71639c9b4e0e8590049ccd80ddd95bbf5918763d86904169856"),
        neutral={"idle": 1, "walk": 2, "backwalk": 3, "jump": 4, "land": 10,  # PC 70
                 "crouchEnter": 18, "crouch": 19, "stand": 20, "turn": 23, "crouchTurn": 24},
        twins=GIGI_TWINS,
        # Giant's, beside the op 0x1f on his counter's variable 4 each opens
        # with (counter_records, PCs 763, 783, ...), which Counter (321)
        # holds at 100 for 100 ticks (PCs 4995–5008) to enter Counter!!
        # (322):
        differ={
            # Kiki's Hit Up within 10 ticks (PC 2156), and no op 0x1e window
            # where Ryuko's opens one for COUNTER HIT.
            "guard", "crouchGuard", "blockStop", "crouchBlockStop", "blockRapid", "timeStopGuard",
            "crouchTimeStopGuard",
            # Giant's, but its last check takes J and K together (PC 2222).
            "blockHeavy",
            # Giant's, but sliding at raw −320 unslowed (PC 2251) or −250
            # (PC 2382) to his −650.
            "crouchBlockHeavy", "crouchBlockRapid",
            # Chung's rand % 3 > 1 (PC 812) to Ryuko's rand % 6 > 2, or no op
            # 0x20.
            "hitHeavy", "airHitHeavy", "tatumakiIn", "tatumakiOut", "launchAway", "chuckToss", "chainPull",
            # Kiki's raw vx −800 (PC 1794).
            "launchDown",
            # Zoma's KO tests (PC 591) and landing wait (PC 614).
            "ko",
            # KAY's: Zoma's KO DOWN (PC 639) and shock.
            "down", "shock",
            # Zoma's.
            "rushAirHit", "airStun", "uppercut", "dragonFireball", "liftUp", "flySide", "flySideWall", "twistSide",
            # Op 0x01 before op 0x02 (PC 1869), as ANMC P's.
            "grabbed",
            # Yo's: clears variable 14 before 8 and 5 (PC 2092), not after.
            "vanish",
            # Giant's own copies of hit heavy and HISA, clearing variable 4
            # (PCs 1356, 1406); FBB is KAY's, rolling rand % 3 > 1 (PC
            # 1391), as Ryuko's BEAM Stand does.
            "fb", "fbb", "fbh",
            # Op 0x16 after clearing the variables (PC 1643), which Ryuko's
            # ERUS INATUMA AIR clears instead.
            "inatuma", "airInatuma",
        },
        # Responses 69 and 70 enter his UNCOUNTER DOWN and Air Fire (124,
        # 125), as Giant's, played as copies.
        aliases={124: 79, 125: 77},
        # Results: 勝ち (56) calls Demo stand (28) once (PC 572) and loops
        # image 211 (PC 578); the draw calls 28 twice (PC 659), spawns TIME
        # UP RUN (64, PC 661) and holds image 2000 (PC 663). Each first enters
        # DEMO air (29) while airborne (op 0x16, PCs 571, 658). The darkening
        # panel, Black (42). The Vs. intro: 開始時 (30) jumps to 開始時 BR (32)
        # for global 3 = 0 (PC 308), which shows its 50-tick display, as KGT 13
        # holds global 14 at 10 (PC 348), spawns Black and OP super Charge (38,
        # PCs 350–351), then jumps to Round 1 (33) + 2 (PC 353), which calls
        # Demo stand once (PC 362).
        actions=dict(win=56, winStand=28, winLoop=(56, 7), draw=63, black=42),
        # 2000–2002: the HUD faces action 72 shows, cycling in his Change form
        # (PCs 730–746), as Ryuko's in EX mode; 328: *name (68, PC 694).
        image_ids={2000, 2001, 2002, 328},
    ),
    "sww": dict(
        source=("26 SWW", "3d59b35b087fc4e294d4987dcd944d1f8b1e00ee32d69d62fbdbf57bec0dc881"),
        neutral={"idle": 1, "walk": 2, "backwalk": 3, "jump": 4, "land": 9,  # PC 55
                 "crouchEnter": 18, "crouch": 19, "stand": 20, "turn": 23, "crouchTurn": 24},
        twins=SWW_TWINS,
        # GIGI's, beside the op 0x1f on his counters' variable 4 each opens
        # with (counter_records): 100 (PCs 856, 1752, ...), which COUNTER
        # CHAIN's counter (319) holds for 70 ticks (PCs 4989–4994), enters
        # CHAIN COOUNTER SUCCESS (325), or Chain Counter Fire (323) from the
        # fire balls (PCs 1396, 1419); 200, which EX Chain (232) holds for 70
        # ticks (PCs 3416–3431), enters EXC Att (233). Beside that:
        differ={
            # Giant's: Kiki's Hit Up within 10 ticks (PC 2187), and no op 0x1e
            # window where Ryuko's opens one for COUNTER HIT.
            "guard", "crouchGuard", "blockHeavy", "crouchBlockHeavy",
            # DIDO's: Stop Stand, time stand and time stop stand hold their
            # slide 23 ticks; so do his Stop Sit, time sit and time stop sit
            # (PCs 2299, 2358, 2419), where hers hold 10.
            "blockStop", "blockRapid", "timeStopGuard", "crouchBlockStop", "crouchBlockRapid", "crouchTimeStopGuard",
            # Chung's rand % 3 > 1 to Ryuko's rand % 6 > 2, or no op 0x20.
            "hitHeavy", "airHitHeavy", "tatumakiIn", "tatumakiOut", "launchAway", "chuckToss", "chainPull",
            # SIN's: the sweep rolls rand % 3 > 1 to skip its sound (PC 869).
            "sweep",
            # Kiki's raw vx −800 (PC 1770).
            "launchDown",
            # Giant's: clear player variable 14, not 1 (PCs 2093, 2109).
            "knockdown", "bounceDown",
            # Zoma's KO tests (PC 574) and landing wait.
            "ko",
            # KAY's: Zoma's KO DOWN (PC 622).
            "down",
            # Zoma's, but setting variable 5 to 10 (PC 1043), which his J Att
            # tests (PCs 814–815), where Zoma's clears it.
            "shock",
            # Zoma's.
            "rushAirHit", "uppercut", "dragonFireball", "liftUp", "flySide", "twistSide",
            # Chung's 1002-tick wait.
            "flySideWall",
            # Ryuko's, also clearing variable 8 after its test (PC 907).
            "launchUp",
            # Ryuko's and Zoma's, also clearing global 13 (PCs 1470, 1494),
            # which neither the engine nor his program reads.
            "stun", "airStun",
            # Op 0x01 before op 0x02 (PC 1846), as ANMC P's.
            "grabbed",
            # Yo's: clears variable 14 before 8 and 5, not after.
            "vanish",
            # HISO's and ALEX's own copy of hit heavy, Giant's of HISA, and
            # SAKUYA's BEAM Stand, rolling rand % 3 > 1 (PC 1432).
            "fb", "fbb", "fbh",
            # Op 0x16 after clearing the variables, which Ryuko's ERUS INATUMA
            # AIR clears instead.
            "inatuma", "airInatuma",
        },
        # Responses 69 and 70 enter his UNCOUNTER DOWN and Air Fire (123,
        # 124), as Giant's, played as copies.
        aliases={123: 79, 124: 77},
        # Results: 勝ち (57) calls Demo stand (28) once (PC 539) and loops
        # PCs 542–559 (PC 560); the draw calls 28 once (PC 642) and loops
        # images 288–289 (PC 646). Each first enters DEMO air (29) while
        # airborne (op 0x16, PCs 538, 641). The darkening panel, Black (43).
        # The Vs. intro, as GIGI's: 開始時 (30) jumps to 開始時 BR (32) for
        # global 3 = 0 (PC 279), which shows its 50-tick display, as KGT 13
        # holds global 14 at 10 (PC 317), spawns Black and OP super Charge (39,
        # PCs 319–320), then jumps to Round 1 (33) + 2 (PC 322), which calls
        # Demo stand once (PC 334).
        actions=dict(win=57, winStand=28, winLoop=(57, 5), draw=64, black=43),
        # 2000–2002: the HUD faces action 72 shows, cycling in EX mode (PCs
        # 690–705), as GIGI's; 399: *name (65, PC 649).
        image_ids={2000, 2001, 2002, 399},
    ),
    "ogi": dict(
        source=("27 OGI", "7a2fb88da89c82aeb63768958f367746dcaf858af9eab03f173f8f1ead0eae2a"),
        neutral={"idle": 1, "walk": 2, "backwalk": 3, "jump": 4, "land": 10,  # PC 58
                 "crouchEnter": 19, "crouch": 20, "stand": 21, "turn": 24, "crouchTurn": 25},
        twins=OGI_TWINS,
        differ={
            # Giant's: Kiki's Hit Up within 10 ticks (PC 2028), and no op 0x1e
            # window where Ryuko's opens one for COUNTER HIT.
            "guard", "crouchGuard", "blockHeavy", "blockStop", "crouchBlockStop", "blockRapid", "crouchBlockRapid",
            "timeStopGuard", "crouchTimeStopGuard",
            # Giant's, but with no check in its last 13 ticks (PC 2125).
            "crouchBlockHeavy",
            # Chung's rand % 3 > 1 (PCs 851, 875, 1262) to Ryuko's rand % 6 >
            # 2, or no op 0x20.
            "hitHeavy", "airHitHeavy", "tatumakiIn", "tatumakiOut", "launchAway", "chuckToss", "chainPull",
            # SAKUYA's rand % 4 > 1 (PCs 1206, 1709, 1732).
            "uppercut", "dragonFireball", "liftUp",
            # SIN's: the sweep rolls rand % 3 > 1 to skip its sound (PC 935).
            "sweep",
            # Kiki's raw vx −800 (PC 1678).
            "launchDown",
            # Zoma's KO tests (PC 673) and landing wait.
            "ko",
            # KAY's: Zoma's KO DOWN (PC 721).
            "down",
            # GON's, clearing variable 6 before 14, but first clearing
            # variable 7 (PC 664), which his program only ever clears.
            "lose",
            # Zoma's.
            "shock", "rushAirHit", "airStun", "flySide", "twistSide",
            # Chung's 1002-tick wait (PC 1190).
            "flySideWall",
            # Op 0x01 before op 0x02 (PC 1750), as ANMC P's.
            "grabbed",
            # Ryuko's, but clearing variable 14 before 5 (PC 1817), not after.
            "musicAttack",
            # Yo's: clears variable 14 before 8 and 5 (PC 1966), not after.
            "vanish",
            # Op 0x16 after clearing the variables (PC 1580), which Ryuko's
            # ERUS INATUMA AIR clears instead.
            "inatuma", "airInatuma",
        },
        # Results: 勝ち (62) calls demo act (29) once (PC 638) and loops image
        # 642 (PCs 659–660); the draw calls 29 once (PC 741) and holds image
        # 142 (PC 745). Each first enters DEMO air (30) while airborne (op
        # 0x16, PCs 637, 740). The darkening panel, Black (47). The Vs.
        # intro: 開始時 (34) jumps to 開始時 BR (36) for global 3 = 0 (PC 345),
        # which rolls rand % 4 > 1 (PC 381), then shows its 50-tick display, as
        # KGT 13 holds global 14 at 10 (PC 382), spawns Black and OP super
        # Charge (43, PCs 384–385) and jumps to Round 1 (37) + 4 (PC 387),
        # which spawns *OP obj (33) twice (PCs 401–402) and calls OP motion RP
        # (41) 14 times (PC 403); the roll's other half, after its own 50-tick
        # display (PC 389), jumps to RANDON OP1 (31) + 2 (PC 393), as long.
        actions=dict(win=62, winStand=29, winLoop=(62, 23), draw=69, black=47),
        # 2001: the HUD face action 77 shows (PC 789); 648: *name (70, PC
        # 749).
        image_ids={2001, 648},
    ),
    "ziro": dict(
        source=("28 ZIRO", "baa3606df8a5deffcf74ab4df961416f94c5674f5f40aea9be9124dc087f6295"),
        neutral={"idle": 1, "walk": 2, "backwalk": 3, "jump": 4, "land": 10,  # PC 72
                 "crouchEnter": 19, "crouch": 20, "stand": 21, "turn": 24, "crouchTurn": 25},
        twins=ZIRO_TWINS,
        differ={
            # Giant's: Kiki's Hit Up within 10 ticks (PC 2242), and no op 0x1e
            # window where Ryuko's opens one for COUNTER HIT.
            "guard", "crouchGuard", "crouchBlockHeavy", "blockStop", "crouchBlockStop", "blockRapid",
            "crouchBlockRapid", "timeStopGuard", "crouchTimeStopGuard",
            # Giant's, but with no check in its last 13 ticks (PC 2308).
            "blockHeavy",
            # SAKUYA's rand % 4 > 1 (PCs 1071, 1095, 1183, 1481, 1503) to
            # Ryuko's rand % 6 > 2.
            "hitHeavy", "airHitHeavy", "launchAway", "tatumakiIn", "tatumakiOut",
            # Rand % 4 > 1 (PC 1116), where Ryuko's has none, to 94 + 18, past
            # its voice and first display, as SAKUYA's.
            "jumpHit",
            # No op 0x20 where Ryuko's rolls rand % 6 > 2: Kiki's uppercut
            # family, Zoma's chuck toss and SIN's Chain pull back.
            "uppercut", "dragonFireball", "liftUp", "chuckToss", "chainPull",
            # Kiki's raw vx −800 (PC 1899).
            "launchDown",
            # Zoma's KO tests (PC 779), but for its op 0x1f's r[6:9], which a
            # test doesn't read (0x4138d1).
            "ko",
            # His own KO down (70): past Zoma's landing wait and life test
            # (PCs 826–827), it rolls rand % 3 > 1 (PC 828) for a sound, gets
            # up and rolls rand % 4 > 2 (PC 834) into Random lose (75), or
            # flashes red into ko DOWN2 (71, PC 851), which bursts and flies.
            "down",
            # ERUS's, also clearing variable 7 (PC 772).
            "lose",
            # Ryuko's, without clearing variable 2.
            "fly",
            # Zoma's, without clearing variable 14.
            "shock",
            # Zoma's.
            "rushAirHit", "airStun", "flySide", "twistSide",
            # Chung's 1002-tick wait (PC 1412).
            "flySideWall",
            # Op 0x01 before op 0x02 (PC 1967), as ANMC P's.
            "grabbed",
            # Ryuko's, but rolling rand % 11 > 1 (PC 2038) to her rand % 31 > 1.
            "musicAttack",
            # Yo's: clears variable 14 before 8 and 5 (PC 2180), not after.
            "vanish",
            # Op 0x16 after clearing the variables (PC 1801), which Ryuko's
            # ERUS INATUMA AIR clears instead.
            "inatuma", "airInatuma",
        },
        # Results: 勝ち (66) calls demo act (30) once (PC 759) and loops image
        # 142 (PCs 765–766); the draw calls 30 once (PC 940), steps back at raw
        # −200 (PC 944, resultScripts) and loops a call of Randon op rp (32,
        # PCs 947–948). Each first enters DEMO air (52)
        # while airborne (op 0x16, PCs 756, 938). The darkening panel, Black
        # (49). The Vs. intro: 開始時 (36) jumps to 開始時 BR (38) for global 3 =
        # 0 (PC 390), which rolls rand % 6 > 3 (PC 428) and, as KGT 13 holds
        # global 14 at 10 (PC 429), rises (PC 430), stops there for 42 ticks
        # (PCs 432–433), spawns Black and OP super Charge (45, PCs 434–435) and
        # enters Round 1 (39) + 6 (PC 438), which falls (PC 459) and lands into
        # 39 + 11 (slot 1, PC 458); the roll's other third shows image 466 for
        # 50 ticks, as its own global 14 = 0 test (PC 439) fails too (PC 440),
        # and enters RANDOM OP1 (31) + 2 (PC 444). His KO down rolls (PCs 828,
        # 834) and runs on into ko DOWN2, ko down 2 fly and ko DOWN3 (71–73),
        # which the match plays from its timeline.
        actions=dict(win=66, winStand=30, winLoop=(66, 10), draw=78, drawLoop=32, black=49),
        # 2000–2002 and 2006: the HUD faces action 87 shows, cycling in EX mode
        # (PCs 994–1008); 478: *name (79, PC 952).
        image_ids={2000, 2001, 2002, 2006, 478},
    ),
    "masa": dict(
        source=("29 MASA", "7342b136f942f4eaf52e9ac38b7f631b3c2b6d45f5fcd57ecb2af703855b2526"),
        neutral={"idle": 1, "walk": 2, "backwalk": 3, "jump": 4, "land": 9,  # PC 36
                 "crouchEnter": 22, "crouch": 23, "stand": 24, "turn": 27, "crouchTurn": 28},
        twins=MASA_TWINS,
        # His darkening is variable 13, which his Black (75) tests (PC 664)
        # and his supers set to 100 (PCs 4105, 4364, 5124, ...), so nearly
        # every reaction clears 13 where Ryuko's clears 14 (PCs 1076, 2264,
        # ...), or clears it where hers clears nothing:
        differ={
            # Giant's, clearing 13 where his clear 14, but their last Hit Up
            # check, into Counter Attack (221), has a 13-tick window (PCs
            # 2277, 2301) to his 10.
            "guard", "crouchGuard",
            # Giant's, clearing 13 where his clear 14: Kiki's Hit Up within 10
            # ticks, and no op 0x1e window where Ryuko's opens one for COUNTER
            # HIT.
            "blockHeavy", "blockStop", "crouchBlockStop", "blockRapid", "crouchBlockRapid", "timeStopGuard",
            "crouchTimeStopGuard",
            # The same, but with a 23-tick display (PC 2374) for his 13.
            "crouchBlockHeavy",
            # Ryuko's, clearing 13 where hers clear 14.
            "airGuard", "airBlockHeavy", "airBlockRapid", "airTimeStopGuard", "hit", "airHit", "jumpHit",
            "drillDown", "dstToss", "twist", "hitPull", "launchUp", "sweep", "hitRapid", "airHitRapid", "fly",
            "stun", "fireLaunch", "gonMiss", "chuckUp", "twistSideHit", "icePunch", "airIcePunch", "hisoStop",
            "chuckYo",
            # Chung's rand % 3 > 1 (PCs 1118, 1141) to Ryuko's rand % 6 > 2,
            # or no op 0x20, clearing 13.
            "hitHeavy", "airHitHeavy", "launchAway", "chuckToss",
            # Kiki's uppercut family, without Ryuko's rand % 6 > 2, clearing 13.
            "uppercut", "dragonFireball", "liftUp",
            # OS FENG's Tatumakis, clearing 13.
            "tatumakiIn", "tatumakiOut",
            # SAKUYA's, clearing 13 (PC 1888).
            "launchDown",
            # Zoma's, clearing 13.
            "shock", "airStun", "flySide", "twistSide", "inatuma",
            # HISO's, clearing 13 (PC 1864).
            "rushAirHit",
            # SIN's Chain pull back, clearing 13 (PC 1607).
            "chainPull",
            # ANMC P's op 0x01 before op 0x02, clearing 13 (PC 1963).
            "grabbed",
            # Yo's: clears 13 before 8 and 5 (PC 2188), not after.
            "vanish",
            # Ryuko's, clearing 13 (PCs 2233, 2249) where hers clear 6.
            "knockdown", "bounceDown",
            # Ryuko's, then a voice from a chain of rolls, rand % 9 > 1 to
            # rand % 3 > 1 (PCs 2205–2225), as it starts (GET_UP_ROLLS).
            "getUp",
            # Zoma's KO tests (PC 900), after jumping to KO 2 (99, PC 899) for
            # variable 14 = 10, which only his 開始時 D50 and D10 (47–48, PCs
            # 397, 409) set.
            "ko",
            # Ryuko's, after jumping to KO 2 2nd (100, PC 925) for variable
            # 14 = 10.
            "koAgain",
            # Zoma's KO DOWN.
            "down",
            # Ryuko's, clearing only 13 (PC 893) where hers clears 14, 6 and 8.
            "lose",
            # Clears variables 6, 8, 13 and 5 (PCs 2029–2033), then rolls rand %
            # 3 > 1 (PC 2036) past a voice that a chain of rolls picks (PCs
            # 2040–2061) to call its displays ten times (PC 2038), 100 ticks
            # for Ryuko's 10, which the match follows (Match.musicAttack).
            "musicAttack",
            # Chung's 1002-tick wait.
            "flySideWall",
            # Op 0x16 after clearing the variables, which Ryuko's ERUS INATUMA
            # AIR clears instead.
            "airInatuma",
        },
        # Results: 勝ち (94) calls DEMO STAND (32) twice (PC 861), rolls a voice
        # (PCs 862–880, resultScripts) and jumps to Win Motion (95, PC 881),
        # which loops images 450–451 from PC 889 (PC 891); it plays flattened,
        # then that loop. The draw (105) calls 32 twice
        # (PC 1006) and holds image 122 (PC 1008). Each first enters DEMO air
        # (33) while airborne (op 0x16, PCs 860, 1005). The darkening panel,
        # Black (75). The Vs. intro: 開始時 (44) jumps to 開始時 BR (52) for
        # global 3 = 0 (PC 348), which, shows its 50-tick display, as KGT 13
        # holds global 14 at 10 (PC 453), spawns Black and OP super Charge (71,
        # PCs 455–456) and enters OP normal (65) + 3 (PC 458), which calls TVS
        # S 2 (68) 20 times (PC 607) and DEMO STAND twice (PC 609); it plays
        # flattened. 開始時's test of global 10 for 10 (PC 347), into 開始時 SELECT
        # (51), passes only in story's mode select.
        actions=dict(win=94, winStand=32, winLoop=(95, 7), draw=105, black=75),
        flat={"win"},
        # 2001: the HUD face action 117 shows (PC 1056); 139: *name (106, PC
        # 1012).
        image_ids={2001, 139},
    ),
    "times": dict(
        source=("30 3-TIMES", "9193936fbd71a05971d7acb6038f0278464ca08fbb3b267f9675771c45cefb59"),
        neutral={"idle": 1, "walk": 2, "backwalk": 3, "jump": 4, "land": 10,  # PC 35
                 "crouchEnter": 14, "crouch": 15, "stand": 16, "turn": 19, "crouchTurn": 20},
        twins=TIMES_TWINS,
        # His darkening is variable 13, as MASA's: his Black (75) tests it
        # (PC 573) and his supers set it to 100 (PCs 2926, 3316, 3730), so
        # his reactions clear 13 where Ryuko's clear 14, and never his unused
        # 6, which hers clear too:
        differ={
            # Ryuko's, clearing 14, but gaining more power (op 0x15: 2, 5 and
            # 3 to her 1, 3 and 2, PCs 2176, 2209, ...) without her op 0x10
            # into its COUNTER NO form, op 0x1e or Hit Up checks into COUNTER
            # HIT, so each holds one longer display (PCs 2182, 2218, ...).
            "guard", "crouchGuard", "blockHeavy", "crouchBlockHeavy", "blockStop", "crouchBlockStop",
            "blockRapid", "crouchBlockRapid", "timeStopGuard", "crouchTimeStopGuard",
            # Ryuko's, gaining more power (PCs 2198, ...).
            "airGuard", "airBlockHeavy", "airBlockRapid", "airTimeStopGuard",
            # Ryuko's, clearing only 13 (PCs 974, ...).
            "hit", "airHit", "jumpHit", "drillDown", "dstToss", "twist", "hitPull", "sweep", "hitRapid",
            "airHitRapid", "stun", "fireLaunch", "gonMiss", "chuckUp", "twistSideHit", "icePunch", "airIcePunch",
            "hisoStop", "chuckYo",
            # Chung's rand % 3 > 1 (PCs 1015, 1038) to Ryuko's rand % 6 > 2,
            # or no op 0x20, clearing only 13.
            "hitHeavy", "airHitHeavy", "launchAway", "chuckToss",
            # Kiki's uppercut family, without Ryuko's rand % 6 > 2, clearing
            # only 13 (PC 1348, ...).
            "uppercut", "dragonFireball", "liftUp",
            # OS FENG's Tatumakis, clearing only 13 (PC 1401, ...).
            "tatumakiIn", "tatumakiOut",
            # SAKUYA's, clearing only 13 (PC 1787).
            "launchDown",
            # Zoma's, clearing only 13 (PCs 1254, 1759, ...).
            "shock", "airStun", "flySide", "twistSide", "inatuma", "rushAirHit",
            # SWW's Hit UP, clearing only 13 (PC 1133).
            "launchUp",
            # ZIRO's FLY NO HIT, clearing only 13 (PC 1368).
            "fly",
            # SIN's Chain pull back, clearing only 13 (PC 1504).
            "chainPull",
            # ANMC P's op 0x01 before op 0x02, clearing only 13 (PC 1862).
            "grabbed",
            # Yo's: clears 13 before 8 and 5 (PC 2096), not after.
            "vanish",
            # MASA's: Ryuko's, clearing 13 (PCs 2142, 2158) where hers clear 6.
            "knockdown", "bounceDown",
            # MASA's: Ryuko's, then a voice from a chain of rolls, rand % 9 >
            # 1 to rand % 3 > 1 (PCs 2114–2134).
            "getUp",
            # Giant's KO tests (PC 801), after jumping to KO 2 (98, PC 800)
            # for variable 14 = 10, which only his 開始時 D50 and D10 (47–48,
            # PCs 316, 325) set.
            "ko",
            # MASA's: Ryuko's, after jumping to KO 2 2nd (99, PC 826) for
            # variable 14 = 10.
            "koAgain",
            # KAY's KO down.
            "down",
            # MASA's: Ryuko's, clearing only 13 (PC 794) where hers clears 14,
            # 6 and 8.
            "lose",
            # MASA's, but clearing variables 8, 5 and 13 (PCs 1930–1932): it
            # rolls rand % 3 > 1 (PC 1936) past a voice that a chain of rolls
            # picks (PCs 1940–1961) to call its displays ten times (PC 1938),
            # which the match follows (Match.musicAttack).
            "musicAttack",
            # Chung's 1002-tick wait.
            "flySideWall",
            # Op 0x16 after clearing the variables, which Ryuko's ERUS INATUMA
            # AIR clears instead.
            "airInatuma",
        },
        # Results: 勝ち (94) calls DEMO STAND (32) twice (PC 769), rolls a voice
        # (PCs 770–788) and loops his stance from PC 789 (PC 792); the draw
        # (104) calls 32 twice (PC 907) and holds image 122 (PC 909). Each
        # first enters DEMO air (33) while airborne (op 0x16, PCs 768, 906).
        # The darkening panel, Black (75). The Vs. intro: 開始時 (44) jumps
        # to 開始時 BR (52) for global 3 = 0 (PC 267), which, shows its 50-tick
        # display, as KGT 13 holds global 14 at 10 (PC 369), spawns Black and
        # OP super Charge (71, PCs 371–372) and enters OP normal (65) + 2 (PC
        # 374), which fades him in and calls DEMO STAND 7 times (PC 525); it
        # plays flattened. 開始時's test of global 10 for 10 (PC 266), into 開始時
        # SELECT (51), passes only in story's mode select.
        actions=dict(win=94, winStand=32, winLoop=(94, 22), draw=104, black=75),
        # 2001: the HUD face action 114 shows (PC 953); 139: *name (105, PC
        # 913).
        image_ids={2001, 139},
    ),
    "zenka": dict(
        source=("31 ZENKA", "477bcfe7d3938cba1bf86cfffc9972345ecfc50af93f4f317af14372244b3b38"),
        neutral={"idle": 1, "walk": 2, "backwalk": 3, "jump": 4, "land": 10,  # PC 63
                 "crouchEnter": 18, "crouch": 19, "stand": 20, "turn": 23, "crouchTurn": 24},
        twins=ZENKA_TWINS,
        # His darkening is variable 13, as MASA's: his Black (54) tests it
        # (PC 602) and his supers set it to 100 (PCs 3669, 3877, 3916, 4050,
        # 4082, 4183), so his reactions clear 13 where Ryuko's clear 14. Most
        # also test variable 14 for 10 (op 0x1f, PCs 959, 980, ...), which
        # 開始時 yowai (33, PC 478) sets at global 1 = 1000, as VS's select
        # screen leaves it, to skip their last body box (179%, not 100%):
        # their yowai clips keep it, as his moves' tests enter their yowai
        # forms (P1 y, 201, PC 2595, ...):
        differ={
            # Giant's guards (Hit Up within 10 ticks into Counter Hit, 195,
            # which spends 100 power, PC 2565), clearing 13.
            "guard", "crouchGuard", "blockHeavy", "crouchBlockHeavy", "blockStop", "crouchBlockStop",
            "blockRapid", "crouchBlockRapid", "timeStopGuard", "crouchTimeStopGuard",
            # Ryuko's, clearing 13, without the test.
            "airGuard", "airBlockHeavy", "airBlockRapid", "airTimeStopGuard", "chuckYo", "musicAttack",
            # Ryuko's, clearing 13, with it.
            "hit", "airHit", "drillDown", "dstToss", "dstTossSpin", "twist", "twisting", "twisting2", "hitPull",
            "slamBounce", "hitRapid", "airHitRapid", "shockLoop", "stun", "twistFly", "twistWall", "twistSideHit",
            "inatumaRp", "icePunch", "airIcePunch", "hisoStop", "airHisoStop",
            # Ryuko's, then losing 40 life again (op 0x15, PC 2111).
            "gonMiss",
            # Ryuko's, then 1030 ticks for her 1205 to land (PC 2062).
            "chuckUp",
            # Ryuko's, clearing 13 where hers clears 14, after a test of
            # variable 0 for 10 (PC 802), which nothing of his sets, into his
            # empty Start KO 3 (46).
            "lose",
            # Zoma's, clearing 13, with the test.
            "dstTossSpin2", "twistSide", "inatuma", "airInatuma", "flySideWall",
            # Zoma's, clearing 13, without it.
            "shock",
            # Zoma's, with 1005 ticks for his 1205 to land (PCs 1859, 2029,
            # 1662) or 1030 (PCs 1386, 1922, 1947).
            "rushAirHit", "chuckToss", "airStun", "uppercut", "dragonFireball", "liftUp",
            # Chung's, with 1005 ticks for his 1205 (PCs 1444, 1562), or a
            # zero-length display, holding to the landing (PC 1120).
            "flySide", "tatumakiIn", "chainPull", "launchAway",
            # G Suneo's, without clearing variable 7, or the roll (tatumakiOut),
            # or rolling rand % 3 > 1 (PC 1085) as Ryuko's does (sweep).
            "launchUp", "fireLaunch", "tatumakiOut", "sweep",
            # ERUS's.
            "hitHeavy",
            # SIN's, stopping (PC 1014) before op 0x15 (PC 1017).
            "airHitHeavy",
            # Yo's: the jump hit, and the Chuck 消える clearing 13 before 8
            # and 5.
            "jumpHit", "vanish",
            # Kiki's HISA Down at raw −800 (PC 1880).
            "launchDown",
            # REAR's.
            "knockdown", "bounceDown",
            # ANMC P's op 0x01 before op 0x02.
            "grabbed",
            # ZIRO's FLY NO HIT.
            "fly",
            # G Suneo's KO NORMAL and KO NORMAL 2nd.
            "ko", "koAgain",
            # Zoma's KO DOWN.
            "down",
        },
        # Results: 勝ち (77) calls DEMO STAND (28) once (PC 787), steps back
        # into his stance (284–287, PCs 789–793), rolls a voice (PC 794),
        # calls demo speak rp (38) eight times (PC 798) and holds image 283
        # (PCs 799–800); it plays flattened. The draw (84) holds 283 after the
        # stance (PC 887). Each first enters DEMO air (29) while airborne (op
        # 0x16, PCs 786, 879). The darkening panel, Black (54). The Vs. intro:
        # 開始時 (30) jumps to 開始時 BR (32) for global 3 = 0 (PC 427), which, shows
        # its 50-tick display, as KGT 13 holds global 14 at 10 (PC 464), spawns
        # Black and OP super Charge (49, PCs 466–467), calls demo speak rp ten
        # times (PC 470) and takes her stance. 開始時's test of global 10 for 10
        # (PC 428), into 開始時 BR + 2, passes only in story's mode select.
        actions=dict(win=77, winStand=28, draw=84, black=54),
        flat={"win"},
        # 2001: the HUD face action 92 shows (PC 934); 333: *name (85, PC
        # 891).
        image_ids={2001, 333},
    ),
    "zmega": dict(
        source=("32 Z-MEGA", "1c6e25a2e665b7ccee92d417423d0b52abc4fd9ac9a72b3844c671a0306ff98a"),
        neutral={"idle": 1, "walk": 2, "backwalk": 3, "jump": 4, "land": 10,  # PC 53
                 "crouchEnter": 20, "crouch": 21, "stand": 22, "turn": 25, "crouchTurn": 26},
        twins=ZMEGA_TWINS,
        # His reactions clear variable 14, as Ryuko's do, but never 6, which
        # nothing of his sets:
        differ={
            # 3-TIMES's: Ryuko's, gaining more power (op 0x15: 2, 5 and 3 to
            # her 1, 3 and 2, PCs 1986, 2016, 2077, ...) without her op 0x10
            # into its COUNTER NO form, op 0x1e or Hit Up checks into COUNTER
            # HIT, so each holds one longer display.
            "guard", "crouchGuard", "blockHeavy", "crouchBlockHeavy", "blockStop", "crouchBlockStop",
            "blockRapid", "crouchBlockRapid", "timeStopGuard", "crouchTimeStopGuard",
            # 3-TIMES's: Ryuko's, gaining more power (PCs 2006, ...).
            "airGuard", "airBlockHeavy", "airBlockRapid", "airTimeStopGuard",
            # Ryuko's, keeping 6 (PCs 786, ...).
            "hit", "airHit", "jumpHit", "drillDown", "dstToss", "twist", "hitPull", "hitRapid", "airHitRapid",
            "fly", "stun", "fireLaunch", "gonMiss", "chuckUp", "twistSideHit", "musicAttack", "icePunch",
            "airIcePunch", "hisoStop", "chuckYo",
            # SAKUYA's rand % 4 > 1 (PCs 830, 853, 1173, 1654, 1676, 1227,
            # 1248) to Ryuko's rand % 6 > 2.
            "hitHeavy", "airHitHeavy", "uppercut", "dragonFireball", "liftUp", "tatumakiIn", "tatumakiOut",
            # Chung's rand % 3 > 1 (PCs 934, 1336) to Ryuko's rand % 6 > 2,
            # or where hers has none (PC 911), or none where hers has one.
            "launchAway", "chainPull", "sweep", "chuckToss",
            # Kiki's HISA Down at raw −800 (PC 1624), with Zoma's order of op
            # 0x1a and op 0x15 (PC 1615).
            "launchDown",
            # SAKUYA's Hit UP: its op 0x1f on variable 8 (PC 947), which a
            # test doesn't read, in place of Ryuko's two.
            "launchUp",
            # MASA's: Ryuko's, clearing 14 (PCs 1951, 1967) where hers clear 6.
            "knockdown", "bounceDown",
            # ANMC P's op 0x01 before op 0x02 (PC 1693).
            "grabbed",
            # Zoma's.
            "shock", "airStun", "rushAirHit", "flySide", "twistSide", "inatuma",
            # Yo's: clears 14 before 8 and 5 (PC 1898), not after.
            "vanish",
            # Chung's 1002-tick wait (PC 1158).
            "flySideWall",
            # Op 0x16 after clearing the variables, which Ryuko's ERUS INATUMA
            # AIR clears instead.
            "airInatuma",
            # Ryuko's, but rolling rand % 6 > 2 (PC 1937) past a one-tick
            # display whose hit and guard handlers name RAMDOM GET UP (156)
            # while its box (kind 2, PC 1940) sits 9869 pixels down, where
            # nothing meets it; either way it takes 30 ticks, so it plays as a
            # clip through that display, rolling as it starts (GET_UP_ROLLS).
            "getUp",
            # ZIRO's: Zoma's KO tests (PC 647).
            "ko",
            # KAY's: Zoma's KO DOWN (PC 695).
            "down",
            # Ryuko's, keeping 6, after a test of variable 0 for 10 (PC 636),
            # which his form change sets only to 0 and 100, into his empty
            # Start KO 3 (46). It deletes his slots 5 and 9 (PCs 637–638),
            # Shin Z's drain among them.
            "lose",
        },
        # OBJ TO SHIN (195) calls its drain (195 + 5) two hundred times,
        # twice (PCs 2390–2391), then would take 1000 life at 300 or more (PC
        # 2392) and start over (PC 2393). Every pass that runs out takes a
        # point of his 350 life, so the count never runs out: the drain plays
        # as its pass, repeating.
        endless={195},
        # Results: 勝ち (65) calls DEMO stand (30) once (PC 619) and loops image
        # 319 from PC 623 (PC 626), shaking the screen each pass; the draw (73)
        # calls 30 once (PC 716) and loops image 201 (PC 719). Each first
        # deletes his slot 5 (PCs 615, 714) and enters DEMO air (32) while
        # airborne (op 0x16, PCs 616, 715). 勝ち's rand % 6 > 1 into Random win1
        # (53, PC 618) and its test of variable 0 into Win2 (66, PC 617) run in
        # the match (resultScripts). In Shin form the draw's DEMO stand tests
        # variable 0 into DEMO stand sp (31, PC 342), his winStandEx, which the
        # match plays for his Shin form (clipEx). The darkening panel, Black
        # (52). The Vs. intro: 開始時 (33) jumps to 開始時 BR (35) for global 3 = 0 (PC 367),
        # which, shows its 50-tick display, as KGT 13 holds global 14 at 10 (PC
        # 402), spawns Black and OP super Charge (48, PCs 404–405) and enters
        # Round 1 (36) + 2 (PC 407). 開始時's test of global 10 for 10 (PC 368),
        # into 開始時 BR + 2, passes only in story's mode select.
        actions=dict(win=65, winStand=30, winLoop=(65, 9), draw=73, drawLoop=(73, 4), black=52),
        # 2001: the HUD face action 82 shows (PC 767); 322: *name (74, PC
        # 723).
        image_ids={2001, 322},
    ),
    "alpha": dict(
        source=("33 ALPHA", "7fd71636ceb7002768fd9573828f8f90f0f8fd827847913edcb2e87c1f1dad2e"),
        neutral={"idle": 1, "walk": 2, "backwalk": 3, "jump": 4, "land": 9,  # PC 49
                 "crouchEnter": 18, "crouch": 19, "stand": 20, "turn": 23, "crouchTurn": 24},
        twins=ALPHA_TWINS,
        # His darkening is variable 13, as ZENKA's: his Black (59) tests it
        # (PC 816) and his supers set it to 100 (PCs 4545, 5545, 5609, 5645,
        # 6003, 6152), so his reactions clear 13 (PCs 1352, 1373, ...) where
        # Ryuko's clear 14. Most also test variable 14 for 10 (op 0x1f, PCs
        # 1359, 1381, ...), which 開始時 yowai (34, PC 479) sets at global 1 =
        # 1000, as VS's select screen leaves it, to keep a 200% body box:
        # their yowai clips keep it, as his moves' tests enter their yowai
        # forms (PCs 3069, 3092, ...):
        differ={
            # ZENKA's: Giant's guards (Hit Up within 10 ticks into Counter hit,
            # 211, which spends 100 power, PC 3020) and Ryuko's reactions,
            # clearing 13, with or without the test.
            "guard", "crouchGuard", "airGuard", "blockHeavy", "crouchBlockHeavy", "airBlockHeavy", "blockStop",
            "crouchBlockStop", "blockRapid", "crouchBlockRapid", "airBlockRapid", "timeStopGuard",
            "crouchTimeStopGuard", "airTimeStopGuard",
            "hit", "airHit", "hitHeavy", "drillDown", "dstToss", "dstTossSpin", "twist", "twisting", "twisting2",
            "hitPull", "slamBounce", "grabbed", "hitRapid", "airHitRapid", "fly", "shock", "shockLoop", "stun",
            "twistSide", "twistFly", "twistWall", "twistSideHit", "vanish", "inatuma", "inatumaRp", "airInatuma",
            "icePunch", "airIcePunch", "hisoStop", "airHisoStop", "chuckYo",
            # ZENKA's, with the test (PC 2570).
            "gonMiss",
            # Ryuko's, with the test, and clearing 13 (fireLaunch, chuckUp).
            "dstTossSpin2", "fireLaunch", "chuckUp",
            # Chung's 1002-tick wait, with the test.
            "flySideWall",
            # SAKUYA's, clearing 13, with the test.
            "airHitHeavy", "jumpHit", "launchDown", "launchUp", "uppercut", "dragonFireball", "liftUp",
            # Zoma's, clearing 13, with the test.
            "rushAirHit", "chuckToss", "airStun", "flySide",
            # Yo's (launchAway), ERUS's (sweep), HISO's (the Tatumakis), SIN's
            # (chainPull) and OGI's (musicAttack), clearing 13, with it.
            "launchAway", "sweep", "tatumakiIn", "tatumakiOut", "chainPull", "musicAttack",
            # G Suneo's, with the test: the same lengths split across more
            # displays.
            "getUp",
            # Zoma's KO NORMAL, but testing variable 15 for 20 into its 2nd
            # (PC 1089) and setting it (PC 1090) where his test and set 3.
            "ko",
            # Zoma's KO DOWN, but testing and setting global 10 (PCs 1129–
            # 1130), which a test doesn't read.
            "down",
            # Ryuko's, clearing 13 and 8 (PCs 1023–1024), then testing variable
            # 0 for 10 into Start KO 3 (51, PC 1019), which only his Start KO 2
            # (50, PC 737) sets, and variable 15 for 10, 20 and 30 into KO Boss
            # N (87), KO NORMAL 2nd (90) and make hikari (96) + 8 (PCs 1026–
            # 1028), which only KO NORMAL sets, to 20. His yowai form's test of
            # variable 14 (PC 1025) skips those and the KO Boss tests.
            "lose",
        },
        # Results: 勝ち (82) calls demo stand (28) once (PC 1002) and loops his
        # stance from PC 1010 (PC 1017); the draw (98) calls 28 once (PC 1282)
        # and holds image 130 (PC 1285). Each first enters DEMO air (29) while
        # airborne (op 0x16, PCs 1001, 1281). The darkening panel, Black (59).
        # The Vs. intro: 開始時 (31) jumps to 開始時 BR (33) for global 3 = 0
        # (PC 426), which, shows its 50-tick display, as KGT 13 holds global 14
        # at 10 (PC 464), spawns Black and OP super Charge (54, PCs 466–467)
        # and enters OP2 (30) + 2 (PC 469), or for its rand % 3 > 1 (PC 463),
        # after its own 50-tick display (PC 471), Round 1 (35) + 4 (PC 475).
        # 開始時's test of global 10 for 10 (PC 427), into 開始時 BR + 14, passes
        # only in story's mode select.
        actions=dict(win=82, winStand=28, winLoop=(82, 10), draw=98, black=59),
        # 2001: the HUD face action 108 shows (PC 1333); 576: *name (99, PC
        # 1289).
        image_ids={2001, 576},
    ),
    "shinz": dict(
        source=("34 SHIN-Z", "66c59fbf56c8bc5e8011c8aa57832019e3fd70ca401d8ce4bdd764bf804fc424"),
        neutral={"idle": 1, "walk": 2, "backwalk": 3, "jump": 4, "land": 10,  # PC 44
                 "crouchEnter": 19, "crouch": 20, "stand": 21, "turn": 24, "crouchTurn": 25},
        twins=SHINZ_TWINS,
        # His reactions clear variable 14, as Ryuko's do, but never 6, which
        # nothing of his sets:
        differ={
            # Z-MEGA's.
            "guard", "crouchGuard", "airGuard", "blockHeavy", "crouchBlockHeavy", "airBlockHeavy", "blockStop",
            "crouchBlockStop", "blockRapid", "crouchBlockRapid", "airBlockRapid", "timeStopGuard",
            "crouchTimeStopGuard", "airTimeStopGuard",
            "hit", "airHit", "hitHeavy", "airHitHeavy", "twist", "hitPull", "launchDown", "bounceDown", "launchUp",
            "launchAway", "knockdown", "hitRapid", "airHitRapid", "rushAirHit", "shock", "uppercut", "stun",
            "airStun", "dragonFireball", "liftUp", "tatumakiIn", "tatumakiOut", "fireLaunch", "flySide",
            "flySideWall", "twistSideHit", "vanish", "inatuma", "airInatuma", "icePunch", "airIcePunch", "hisoStop",
            # Z-MEGA's, clearing variable 0 first (PCs 1862, 1782, 1765, 1813,
            # 1875, 1894, 1843, 1920), which only his Start KO 2 (44, PC 502)
            # sets.
            "drillDown", "dstToss", "grabbed", "chuckToss", "twistSide", "gonMiss", "chuckUp", "chuckYo",
            # Ryuko's, clearing 0 (PC 1834) where hers clears 6, without her
            # rand % 31 > 1 and its 5-tick display.
            "musicAttack",
            # Ryuko's, keeping 6, and 2 (PC 1275).
            "fly",
            # Ryuko's, keeping 6, without her rand % 6 > 2 (PC 1409).
            "chainPull",
            # Ryuko's, keeping 6, rolling rand % 4 > 1 past the sound (PCs
            # 949, 988).
            "jumpHit", "sweep",
            # Ryuko's, clearing 8, 5 and 14 first (PCs 1542–1544).
            "airHisoStop",
            # Z-MEGA's, rolling rand % 6 > 4 (PC 2013) past its one-tick
            # display whose hit and guard handlers name RAMDOM GET UP (158) and
            # whose box (kind 2, PC 2016) sits 9890 pixels down; either way it
            # takes 30 ticks, played as Z-MEGA's.
            "getUp",
            # Giant's KO NORMAL.
            "ko",
            # Ryuko's, setting variable 3 to 30 (PC 737), which only KO
            # NORMAL's test reads (PC 712).
            "koAgain",
            # Zoma's KO DOWN.
            "down",
            # Ryuko's, clearing 4 and 8 (PCs 707–708), not 14 and 6, after a
            # test of variable 0 for 10 (PC 705) into Start KO 3 (45).
            "lose",
        },
        # Results: 勝ち (67) calls DEMO stand (29) once (PC 696) and loops
        # image 319 from PC 698 (PC 701), shaking the screen each pass; the
        # draw (74) calls 29 once (PC 781) and holds image 236 (PC 783). Each
        # first enters DEMO air (30) while airborne (op 0x16, PCs 695, 780).
        # The darkening panel, Black (50). The Vs. intro: 開始時 (31) jumps to
        # 開始時 BR (33) for global 3 = 0 (PC 300), which, shows its 50-tick
        # display, as KGT 13 holds global 14 at 10 (PC 336), spawns Black and
        # OP super Charge (46, PCs 338–339) and enters Round 1 (34) + 2 (PC
        # 342); it plays flattened. 開始時's test of global 10 for 10 (PC 301),
        # into 開始時 BR + 2, passes only in story's mode select.
        actions=dict(win=67, winStand=29, winLoop=(67, 4), draw=74, black=50),
        # 2001: the HUD face action 84 shows (PC 846); 323: *name (75, PC
        # 787).
        image_ids={2001, 323},
    ),
    "zaku": dict(
        source=("35 ZAKU", "a0fb0fb949e8e4d3a5c1f5d1ad789cf2e49995b40180d5e6358aca3186085088"),
        neutral={"idle": 1, "walk": 12, "backwalk": 13, "jump": 14, "land": 20,  # PC 105
                 "crouchEnter": 24, "crouch": 25, "stand": 26, "turn": 29, "crouchTurn": 30},
        twins=ZAKU_TWINS,
        # His reactions clear variable 13, his darkening's, where Ryuko's clear
        # 14, and test global 10 for 10 into his story modes' Hit Mode (177,
        # 178; PCs 751, 920, ...; counter_records) where hers clear 6, which
        # nothing of his sets. With those swaps:
        differ={
            # Ryuko's.
            "hit", "airHit", "jumpHit", "drillDown", "dstToss", "twist", "hitPull", "launchUp", "sweep",
            "hitRapid", "airHitRapid", "stun", "fireLaunch", "gonMiss", "chuckUp", "twistSideHit", "icePunch",
            "airIcePunch", "hisoStop", "chuckYo",
            # Zoma's.
            "rushAirHit", "shock", "chuckToss", "airStun", "flySide", "twistSide", "inatuma",
            # Kiki's.
            "uppercut", "dragonFireball", "liftUp",
            # Chung's, SIN's, ANMC P's, SAKUYA's, ERUS's, OS FENG's, ZIRO's
            # and Yo's.
            "launchAway", "airHitHeavy", "chainPull", "grabbed", "launchDown", "hitHeavy", "tatumakiIn",
            "tatumakiOut", "fly", "vanish",
            # Ryuko's, without clearing 5 (PCs 1659–1662).
            "musicAttack",
            # Ryuko's, testing variable 14 for above 9 into INAI (11, PC 492),
            # which only his story modes' stance sets (PC 28), and global 10
            # into Single KO (78, PC 493).
            "lose",
            # And unswapped: Z-MEGA's, clearing 13 for 14 (PCs 1809, 1825).
            "bounceDown", "knockdown",
            # Zoma's KO NORMAL and ERUS INATUMA AIR, and Chung's fly side wall
            # hit.
            "ko", "airInatuma", "flySideWall",
            # Z-MEGA's, without clearing 14 first.
            "guard", "crouchGuard", "airGuard", "blockHeavy", "crouchBlockHeavy", "airBlockHeavy", "blockStop",
            "crouchBlockStop", "blockRapid", "crouchBlockRapid", "airBlockRapid", "timeStopGuard",
            "crouchTimeStopGuard", "airTimeStopGuard",
            # Ryuko's, its last display 5 ticks (PC 1805), not 10.
            "getUp",
            # Ryuko's KO DOWN, holding his last display 2000 ticks (PC 544),
            # without her test of global 15 and life check (PCs 645–646), but
            # testing variable 11 into KO Down BR (62, PCs 535, 545).
            "down",
        },
        # Results: 勝ち (56) calls DEMO STAND (34) four times (PC 476) and
        # loops the same stance from PC 478 (PC 481), past his sound (PC
        # 477); the draw (67) loops it from its start (PC 605), calling
        # nothing, so the DEMO STAND its clip opens with changes nothing.
        # Each first enters DEMO air (35) while airborne (op 0x16, PCs 475,
        # 601); their tests of global 10 (PCs 474, 600) keep their
        # fall-through. The darkening panel, Black (55). The Vs. intro: 開始時
        # (36) jumps to 開始時 BR (38) for global 3 = 0 (PC 276), which
        # spawns Black and OP super Charge (44, PCs 312–313) and, past its
        # tests of globals 4 and 5 (PCs 316–320), which character select sets
        # to 0 (CHAR SELECT.DEMO, PCs 7–8), enters Round 1 (39, PC 321).
        # 開始時's test of global 10 for 10 (PC 277), as story's select screen
        # leaves it, enters Single Start (75), his mode select's.
        actions=dict(win=56, winStand=34, winLoop=(56, 5), draw=67, drawLoop=67, black=55),
        # 2001: the HUD face action 72 shows (PC 645); 139: *name (68, PC
        # 609).
        image_ids={2001, 139},
    ),
    "pachelo": dict(
        source=("36 PAC-HELO", "f88af8d6b57b2f5f4daaceddac2f2cd724aeaff7fbaa5a3ac26384705e3774c8"),
        neutral={"idle": 1, "walk": 12, "backwalk": 13, "jump": 14, "land": 20,  # PC 119
                 "crouchEnter": 24, "crouch": 25, "stand": 26, "turn": 29, "crouchTurn": 30},
        # His reactions sit as ZAKU's do, and play as his but where noted.
        twins=ZAKU_TWINS,
        # As ZAKU's, his reactions clear variable 13 where Ryuko's clear 14,
        # and test global 10 for 10 into his story modes' Hit Mode (177, 178;
        # PCs 758, 935, ...) where hers clear 6. With those swaps:
        differ={
            # Ryuko's.
            "hit", "airHit", "jumpHit", "dstToss", "twist", "hitPull", "sweep", "hitRapid", "airHitRapid", "stun",
            "fireLaunch", "gonMiss", "chuckUp", "twistSideHit", "icePunch", "airIcePunch", "hisoStop", "chuckYo",
            "airInatuma",
            # Ryuko's, its last display 1000 ticks (PC 1753), not 0; either
            # waits for landing.
            "drillDown",
            # Ryuko's, but its op 0x1f's r[7:9] (PC 912), which a test doesn't
            # read (0x4138d1), as SAKUYA's.
            "launchUp",
            # Zoma's.
            "rushAirHit", "shock", "chuckToss", "airStun", "flySide", "twistSide", "inatuma",
            # Kiki's.
            "uppercut", "dragonFireball", "liftUp",
            # Chung's, SIN's, ANMC P's, SAKUYA's, ERUS's, OS FENG's, ZIRO's
            # and Yo's.
            "launchAway", "airHitHeavy", "chainPull", "grabbed", "launchDown", "hitHeavy", "tatumakiIn",
            "tatumakiOut", "fly", "vanish",
            # Ryuko's, without clearing 5 (PCs 1712–1715).
            "musicAttack",
            # Ryuko's, testing variable 14 for above 9 into INAI (11, PC 499)
            # and global 10 into BR KO (78, PC 500).
            "lose",
            # And unswapped: Z-MEGA's, clearing 13 for 14 (PCs 1872, 1888).
            "bounceDown", "knockdown",
            # Zoma's KO NORMAL, and Chung's fly side wall hit.
            "ko", "flySideWall",
            # Z-MEGA's, without clearing 14 first.
            "guard", "crouchGuard", "airGuard", "airBlockHeavy", "airBlockRapid", "airTimeStopGuard",
            # Z-MEGA's, without clearing 14 first, holding their last display
            # 33 ticks (PC 1940, ...), not 23.
            "blockHeavy", "crouchBlockHeavy", "blockStop", "crouchBlockStop", "blockRapid", "crouchBlockRapid",
            "timeStopGuard", "crouchTimeStopGuard",
            # Ryuko's KO DOWN, holding his last display 2000 ticks (PC 552),
            # without her test of global 15 and life check (PCs 645–646), but
            # testing variable 11 into KO Down BR (62, PCs 543, 553).
            "down",
        },
        # Results as ZAKU's: 勝ち (56) calls Demo stand (34) four times (PC
        # 484) and loops the same stance from PC 486 (PC 488); the draw (67)
        # loops it from its start (PC 613). Each first enters DEMO air (35)
        # while airborne (PCs 483, 610), past a test of global 10 (PCs 482,
        # 609). The darkening panel, Black (55). The Vs. intro: 開始時 (36)
        # jumps to 開始時 BR (38) for global 3 = 0 (PC 286), which spawns
        # Black and OP super Charge (44, PCs 322–323) and, past its tests of
        # globals 4 and 5 (PCs 326–329), enters Round 1 (39, PC 330).
        # 開始時's test of global 10 for 10 (PC 287), as story's select screen
        # leaves it, enters BR Start (75), his mode select's.
        actions=dict(win=56, winStand=34, winLoop=(56, 5), draw=67, drawLoop=67, black=55),
        # 2001: the HUD face action 72 shows (PC 652); 149: *name (68, PC
        # 617).
        image_ids={2001, 149},
    ),
    "golf": dict(
        source=("37 GOLF", "95d9b0970ee13808b626f1febd77019baea534fd01222c31a282fcc821e84230"),
        neutral={"idle": 1, "walk": 2, "backwalk": 3, "jump": 4, "land": 10,  # PC 38
                 "crouchEnter": 14, "crouch": 15, "stand": 16, "turn": 19, "crouchTurn": 20},
        twins=GOLF_TWINS,
        # His reactions clear variable 14, as Ryuko's do, but never 6, which
        # only his GIANT!! MUSIC ATTACK clears (PC 1390) and nothing reads; most
        # play as Z-MEGA's:
        differ={
            # Z-MEGA's.
            "hit", "airHit", "jumpHit", "drillDown", "dstToss", "twist", "hitPull", "launchDown", "bounceDown",
            "knockdown", "grabbed", "hitRapid", "airHitRapid", "rushAirHit", "chuckToss", "stun", "airStun",
            "fireLaunch", "flySide", "flySideWall", "twistSide", "gonMiss", "chuckUp", "twistSideHit", "vanish",
            "inatuma", "airInatuma", "icePunch", "airIcePunch", "hisoStop", "chuckYo",
            # SHIN-Z's.
            "fly", "chainPull", "ko", "down",
            # ZAKU's: Z-MEGA's, without clearing 14 first.
            "guard", "crouchGuard", "airGuard", "blockHeavy", "crouchBlockHeavy", "airBlockHeavy", "blockStop",
            "crouchBlockStop", "blockRapid", "crouchBlockRapid", "airBlockRapid", "timeStopGuard",
            "crouchTimeStopGuard", "airTimeStopGuard",
            # Ryuko's, keeping 6.
            "launchUp", "sweep", "lose",
            # Ryuko's, keeping 6, without her rand % 6 > 2 (PCs 794, 819, 909,
            # 1159, 1687, 1711, 1215, 1238).
            "hitHeavy", "airHitHeavy", "launchAway", "uppercut", "dragonFireball", "liftUp", "tatumakiIn",
            "tatumakiOut",
            # SWW's: Ryuko's, setting variable 5 to 10 (PC 776), which his J
            # Att tests (PCs 590–591), where hers clears it and sets 6 to 100.
            "shock",
            # Ryuko's, keeping 5 (PCs 1390–1392), but calling its two displays
            # five times (PC 1396) on each pass, which rolls rand % 31 > 1 (PC
            # 1394) to skip its sound; its clip plays flattened, so each pass
            # takes 50 ticks to her 10.
            "musicAttack",
        },
        # Results: 勝ち (44) calls demo act (24) once (PC 391), then plays its
        # sound (PC 392) and loops a single call of it (PCs 393–394); from
        # the sound it plays flattened, then loops demo act. The draw (51)
        # loops the same stance from its start (PC 471), so the demo act its
        # clip opens with changes nothing. Each first enters DEMO air (25)
        # while airborne (op 0x16, PCs 390, 466). The darkening panel, Black
        # (43). The Vs. intro: 開始時 (26) jumps to 開始時 BR (28) for global 3
        # = 0 (PC 205), which spawns Black and OP super Charge (32, PCs
        # 239–240) and enters Round 1 (29, PC 242), which calls demo act
        # three times (PC 262).
        actions=dict(win=(44, 3), winStand=24, winLoop=24, draw=51, drawLoop=51, black=43),
        flat={"win", "musicAttack"},
        # 2001: the HUD face action 56 shows (PC 511); 155: *name (52, PC
        # 475).
        image_ids={2001, 155},
    ),
    "asura": dict(
        source=("38 ASURA", "7dc93f54ea34f63170983ca61e39b649493b409cea2a3b99eb2b94cd3f41dfb1"),
        neutral={"idle": 1, "walk": 2, "backwalk": 3, "jump": 4, "land": 10,  # PC 38
                 "crouchEnter": 14, "crouch": 15, "stand": 16, "turn": 19, "crouchTurn": 20},
        twins=ASURA_TWINS,
        # His reactions play as GOLF's but where noted: they clear variable
        # 14, as Ryuko's do, but never 6, which only his GIANT!! MUSIC ATTACK
        # clears (PC 1398) and nothing reads.
        differ={
            # Z-MEGA's.
            "hit", "airHit", "jumpHit", "drillDown", "dstToss", "twist", "hitPull", "launchDown", "hitRapid",
            "airHitRapid", "rushAirHit", "chuckToss", "stun", "airStun", "fireLaunch", "flySide", "flySideWall",
            "twistSide", "gonMiss", "chuckUp", "twistSideHit", "vanish", "inatuma", "airInatuma", "icePunch",
            "airIcePunch", "hisoStop", "chuckYo",
            # SHIN-Z's.
            "fly", "chainPull", "down",
            # SHIN-Z's, but rolling rand % 3 > 1 (PC 416) for its other voice.
            "ko",
            # ZAKU's: Z-MEGA's, without clearing 14 first.
            "guard", "crouchGuard", "airGuard", "blockHeavy", "crouchBlockHeavy", "airBlockHeavy", "blockStop",
            "crouchBlockStop", "blockRapid", "crouchBlockRapid", "airBlockRapid", "timeStopGuard",
            "crouchTimeStopGuard", "airTimeStopGuard",
            # Ryuko's, keeping 6.
            "launchUp", "sweep", "lose", "knockdown", "bounceDown",
            # Ryuko's, keeping 6, its first display 30 ticks (PC 1344), not 10.
            "grabbed",
            # Ryuko's, keeping 6, without her rand % 6 > 2 (PCs 819, 909, 1159,
            # 1687, 1711, 1215, 1238).
            "airHitHeavy", "launchAway", "uppercut", "dragonFireball", "liftUp", "tatumakiIn", "tatumakiOut",
            # Chung's, keeping 6: Ryuko's, rolling rand % 3 > 1 (PC 571) to her
            # rand % 6 > 2 (PC 794).
            "hitHeavy",
            # Z-MEGA's and SHIN-Z's: Ryuko's, keeping 6, which hers clears and
            # then sets to 100.
            "shock",
            # Ryuko's, keeping 5 (PCs 1398–1400).
            "musicAttack",
        },
        # Results: 勝ち (44) calls demo stand (24) once (PC 392), plays its
        # sound (PC 393) and loops the same stance from PC 394 (PC 398). The
        # draw (51) plays that stance (PCs 474–477), as the demo stand its
        # clip opens with does, then jumps to 勝ち's start (PC 478), from
        # which it plays flattened. Each first enters DEMO air (25) while
        # airborne (op 0x16, PCs 391, 473). The darkening panel, Black (43).
        # The Vs. intro: 開始時 (26) jumps to 開始時 BR (28) for global 3 = 0
        # (PC 207), which spawns Black and OP super Charge (32, PCs 241–242)
        # and enters Round 1 (29, PC 244), which calls demo stand three times
        # (PC 263).
        actions=dict(win=44, winStand=24, winLoop=(44, 4), draw=44, drawLoop=(44, 4), black=43),
        flat={"draw"},
        # 2001: the HUD face action 56 shows (PC 511); 137: *name (52, PC
        # 479).
        image_ids={2001, 137},
    ),
    "ttro": dict(
        source=("39 TTRO", "ba55b2c293accce8c277be1481a55a5ddb65a61ca645ed8b73b4462db4c2e920"),
        neutral={"idle": 1, "walk": 2, "backwalk": 3, "jump": 4, "land": 16,  # PC 51
                 "crouchEnter": 19, "crouch": 20, "stand": 21, "turn": 24, "crouchTurn": 25},
        twins=TTRO_TWINS,
        # His reactions play as GOLF's but where noted:
        differ={
            # GOLF's.
            "hit", "airHit", "jumpHit", "drillDown", "dstToss", "twist", "hitPull", "launchDown", "bounceDown",
            "knockdown", "grabbed", "hitRapid", "airHitRapid", "rushAirHit", "chuckToss", "stun", "airStun",
            "fireLaunch", "flySide", "flySideWall", "twistSide", "gonMiss", "chuckUp", "twistSideHit", "vanish",
            "inatuma", "airInatuma", "icePunch", "airIcePunch", "hisoStop", "fly", "chainPull", "ko", "down",
            "guard", "crouchGuard", "airGuard", "blockHeavy", "crouchBlockHeavy", "airBlockHeavy", "blockStop",
            "crouchBlockStop", "blockRapid", "crouchBlockRapid", "airBlockRapid", "timeStopGuard",
            "crouchTimeStopGuard", "airTimeStopGuard", "launchUp", "sweep", "lose", "hitHeavy", "airHitHeavy",
            "launchAway", "uppercut", "dragonFireball", "liftUp", "tatumakiIn", "tatumakiOut",
            # GOLF's, but holding its pose 70 ticks (PC 1712), not 5.
            "chuckYo",
            # ASURA's: Ryuko's, keeping 6, which hers clears and then sets to
            # 100.
            "shock",
            # ASURA's: Ryuko's, keeping 5 (PCs 1620–1622).
            "musicAttack",
            # Ryuko's, but falling from its toss on a held pose (PC 1508)
            # without her 20-tick one first.
            "slamBounce",
        },
        # Results: 勝ち (57) calls DEMO ACT (29) once (PC 535) and loops his
        # last pose from PC 544 (PC 545); the draw (65) calls 29 once (PC 628)
        # and loops its pose (PCs 631–632). Each first enters DEMO air (30)
        # while airborne (op 0x16, PCs 534, 627). The darkening panel, Black
        # (43). The Vs. intro: 開始時 (31) jumps to 開始時 BR (33) for global 3
        # = 0 (PC 279), which, shows its 50-tick display, as KGT 13 holds
        # global 14 at 10 (PC 314), spawns Black and OP super Charge (39, PCs
        # 316–317) and enters Round 1 (34) + 2 (PC 319), which calls DEMO ACT
        # twice (PC 333). 勝ち's rand % 3 > 1 (PC 537), into WIN 2 (58), rolls in
        # the match (resultScripts).
        actions=dict(win=57, winStand=29, winLoop=(57, 11), draw=65, drawLoop=(65, 5), black=43),
        # His jumps (4) leave their takeoff for J RP (7, PC 55), so the jump
        # plays flattened too.
        flat={"jump"},
        # 2001: the HUD face action 71 shows (PC 674); 170: *name (66, PC
        # 636).
        image_ids={2001, 170},
    ),
    "astroman": dict(
        source=("40 ASTROMAN", "befb82c288d987b36bc1f3a8458f3742834b07da00bff192d1be6e782ac9782d"),
        neutral={"idle": 1, "walk": 2, "backwalk": 3, "jump": 4, "land": 12,  # PC 66
                 "crouchEnter": 19, "crouch": 20, "stand": 21, "turn": 24, "crouchTurn": 25},
        twins=ASTROMAN_TWINS,
        # His reactions play as TTRO's but where noted:
        differ={
            # TTRO's.
            "hit", "airHit", "jumpHit", "drillDown", "dstToss", "twist", "hitPull", "launchDown", "bounceDown",
            "knockdown", "hitRapid", "airHitRapid", "rushAirHit", "chuckToss", "stun", "airStun", "fireLaunch",
            "flySide", "flySideWall", "twistSide", "gonMiss", "chuckUp", "twistSideHit", "vanish", "inatuma",
            "airInatuma", "icePunch", "airIcePunch", "fly", "chainPull", "ko", "guard", "crouchGuard", "airGuard",
            "blockHeavy", "crouchBlockHeavy", "airBlockHeavy", "blockStop", "crouchBlockStop", "blockRapid",
            "crouchBlockRapid", "airBlockRapid", "timeStopGuard", "crouchTimeStopGuard", "airTimeStopGuard",
            "launchUp", "sweep", "lose", "hitHeavy", "airHitHeavy", "launchAway", "uppercut", "dragonFireball",
            "liftUp", "tatumakiIn", "tatumakiOut", "chuckYo", "shock", "musicAttack", "slamBounce",
            # TTRO's, but setting its land handler (PC 1744) before its
            # motion, not after.
            "grabbed",
            # TTRO's, but bursting again on a 20-tick pose (PCs 704–706)
            # before its 50 and fading his colour over five 10-tick ones
            # after (PCs 710–719).
            "down",
            # TTRO's and Ryuko's, but holding their pose 33 ticks (PCs 1499,
            # 1516), not 36.
            "hisoStop", "airHisoStop",
            # Ryuko's, but lying on a 0-tick display (PC 694), not 1205.
            "koAgain",
        },
        # Results: 勝ち (57) calls Demo act (29) once (PC 620), shrinks back into
        # a slight boy (PCs 621–631), plays sound 2 (PC 633) and loops its last
        # pose from PC 636 (PC 637); the draw (64) calls 29 once (PC 740) and
        # loops its last pose from PC 746 (PC 747). Each first enters DEMO air
        # (30) while airborne (op 0x16, PCs 619, 739). The darkening panel,
        # Black (43). The Vs. intro: 開始時 (31) jumps to 開始時 BR (33) for global 3
        # = 0 (PC 359), which, shows its 50-tick display, as KGT 13 holds
        # global 14 at 10 (PC 394), spawns Black and OP super Charge (39, PCs
        # 396–397) and enters Round 1 (34) + 2 (PC 399), whose roll (PC 402)
        # picks its voice. 勝ち's rand % 3 > 1 (PC 632), which only picks its
        # voice, rolls in the match (resultScripts).
        actions=dict(win=57, winStand=29, winLoop=(57, 18), draw=64, drawLoop=(64, 8), black=43),
        # 2001: the HUD face action 69 shows (PC 769); 170: VS NAME (56, PC
        # 610), since he has no *name.
        image_ids={2001, 170},
    ),
    "yinan": dict(
        source=("41 YINAN", "89741cec882bf25a4957a0a3b1afa464fd7890007be6a054745b059111556caf"),
        neutral={"idle": 1, "walk": 2, "backwalk": 3, "jump": 4, "land": 9,  # PC 71
                 "crouchEnter": 26, "crouch": 27, "stand": 28, "turn": 31, "crouchTurn": 32},
        twins=YINAN_TWINS,
        # Her reactions play as Giant's but where noted:
        differ={
            # Giant's.
            "guard", "crouchGuard", "blockHeavy", "hitHeavy", "airHitHeavy", "blockRapid", "timeStopGuard",
            "blockStop", "crouchBlockStop", "launchAway", "down", "hitRapid", "rushAirHit", "fbb", "stun",
            "tatumakiIn", "tatumakiOut", "twistSide", "inatuma", "airInatuma", "chainPull",
            # Giant's, but lying on a 0-tick display (PCs 1113, 1127, 2135,
            # 2542, 2053), not 1205.
            "ko", "koAgain", "fbh", "chuckToss", "airStun",
            # Giant's, but holding a 0-tick display (PCs 1640, 1703), not
            # 1002.
            "flySide", "flySideWall",
            # Kiki's: Giant's without his roll, the last two lying on a
            # 0-tick display (PCs 2442, 2466), not 1205.
            "uppercut", "dragonFireball", "liftUp",
            # Giant's, rolling rand % 3 > 1 (PC 1377).
            "jumpHit",
            # Giant's, but holding its last pose 8 ticks (PC 2877), not 10.
            "crouchBlockHeavy",
            # Giant's, but holding their last pose 23 ticks (PCs 3015, 3079),
            # not 13.
            "crouchBlockRapid", "crouchTimeStopGuard",
            # Giant's, but falling at raw vx −1000 (PC 2593), not −800, on a
            # 1000-tick display, not 0.
            "drillDown",
            # Giant's, but giving the striker no power before the stops (PC
            # 2389), not 3 after, and falling at raw vx −500 (PC 2398), not
            # −800.
            "launchDown",
            # Giant's, clearing variables 6, 5, 8, 4 and 14 first (PCs
            # 2401–2405).
            "slamBounce",
            # REAR's: Giant's, clearing variable 1 too (PCs 2752, 2734).
            "bounceDown", "knockdown",
            # ANMC P's: op 0x01 before op 0x02 (PCs 2479–2480).
            "grabbed",
            # Giant's, testing variable 0 for 10 first (PC 1078), which never
            # holds.
            "lose",
            # Zoma's: Giant's without clearing variable 1.
            "shock",
            # Giant's, but giving the striker 13 power (PC 2068), not 3.
            "fb",
            # Yo's: Giant's, clearing variable 14 before 8 and 5 (PC 2708).
            "vanish",
        },
        # Ryuko's DOWN and J attack responses name her 'ヒット (UNCOUNTER)
        # DOWN' (154) and 'ヒット (UNCOUNTER) Air Fire' (155), as Giant's.
        aliases={154: 79, 155: 77},
        # Results: 勝ち (79) calls Demo Stand (36) once (PC 908) and loops her
        # last two poses from PC 922 (PC 924); the draw (98) calls 36 once (PC
        # 1162) and loops from PC 1177 (PC 1193). Each first enters DEMO air
        # (37) while airborne (op 0x16, PCs 905, 1161). The darkening panel,
        # Black (57). The Vs. intro: 開始時 (38) jumps to 開始時 BR (41) for global 3
        # = 0 (PC 566), which spawns Black and OP super Charge (59, PCs
        # 614–615) and her four friends (PCs 616–620) and, as KGT 13 holds
        # global 14 at 10 (PC 621), shows its 48-tick display (PC 622) before
        # its jump to Round 1 (42) + 7 (PC 624); her friends (41 + 13 to + 25)
        # fail their global 14 = 0 tests (PCs 625–637) as well, running their
        # 50-tick displays first. 勝ち's rand % 6 > 3 rolls into Win 2 (82) and
        # Win 3 (90) (PCs 906–907) roll in the match (resultScripts), which
        # takes each win's test of variable 0 = 100 into its EX form (PCs 909,
        # 957, 1048), and the draw's into Stop (97, PC 1163).
        actions=dict(win=79, winStand=36, winLoop=(79, 18), draw=98, drawLoop=(98, 17), black=57),
        # 2001, 2002, 2007 and 2008: the HUD faces action 104 shows (PCs
        # 1240–1254); 349: *name (99, PC 1197).
        image_ids={2001, 2002, 2007, 2008, 349},
    ),
    "aya": dict(
        source=("42 AYA", "3a9c8740b368b0648d9dd44bad7e448602f5c241d52438e95f7a9441f99c39f7"),
        neutral={"idle": 1, "walk": 2, "backwalk": 3, "jump": 4, "land": 9,  # PC 53
                 "crouchEnter": 19, "crouch": 20, "stand": 21, "turn": 24, "crouchTurn": 25},
        twins=AYA_TWINS,
        # Her reactions play as YINAN's but where noted:
        differ={
            # YINAN's.
            "guard", "crouchGuard", "blockHeavy", "crouchBlockHeavy", "hitHeavy", "airHitHeavy", "jumpHit",
            "blockRapid", "crouchBlockRapid", "timeStopGuard", "crouchTimeStopGuard", "blockStop", "crouchBlockStop",
            "launchDown", "slamBounce", "bounceDown", "knockdown", "ko", "koAgain", "down", "lose", "hitRapid",
            "shock", "fbb", "fbh", "chuckToss", "stun", "airStun", "dragonFireball", "liftUp", "flySide",
            "flySideWall", "twistSide", "vanish", "inatuma", "airInatuma",
            # YINAN's, but lying on a 0-tick display (PCs 961, 938, 914, 1763,
            # 1190, 1249, 1272, 1344, 1952, 1367), not 1205.
            "launchUp", "launchAway", "sweep", "rushAirHit", "uppercut", "tatumakiIn", "tatumakiOut", "fireLaunch",
            "chuckUp", "chainPull",
            # YINAN's, but holding a 0-tick display (PC 1967), not 1000.
            "drillDown",
            # Giant's, giving the striker 3 power (PC 1478), not YINAN's 13.
            "fb",
        },
        # Ryuko's DOWN and J attack responses name her 'ヒット (UNCOUNTER)
        # DOWN' (150) and 'ヒット (UNCOUNTER) Air Fire' (151), as Giant's.
        aliases={150: 79, 151: 77},
        # Results: 勝ち (74) calls Demo Stand (29) once (PC 600) and holds
        # her last pose on a 0-tick display (PC 605); the draw (92) calls 29
        # once (PC 698) and loops image 201 from PC 699 (PC 701). Each first
        # enters DEMO air (30) while airborne (op 0x16, PCs 599, 697). The
        # darkening panel, Black (50). The Vs. intro: 開始時 (31) jumps to
        # 開始時 BR (34) for global 3 = 0 (PC 315), which spawns Black and OP
        # super Charge (52, PCs 361–362) and, as KGT 13 holds global 14 at 10
        # (PC 363), shows its 48-tick display (PC 364) before its fader, Round
        # 1 (35, PC 366) and 開始時 + 23 (PC 368), which calls Demo Stand once (PC
        # 340).
        actions=dict(win=74, winStand=29, draw=92, drawLoop=(92, 3), black=50),
        # 2001: the HUD face action 100 shows (PC 747); 349: *name (93, PC
        # 705).
        image_ids={2001, 349},
    ),
    "dora": dict(
        source=("46 B6", "09b4d37681acc17ab8a9c4370683b44a096a0890dbb18e0265dad2831a9a3e32"),
        neutral={"idle": 1, "walk": 2, "backwalk": 3, "jump": 4, "land": 10,  # PC 47
                 "crouchEnter": 18, "crouch": 19, "stand": 20, "turn": 23, "crouchTurn": 24},
        twins=DORA_TWINS,
        # His file is SEAN's reworked (it keeps SEAN's name image, 247, and
        # sprites); his reactions play as SEAN's but where noted:
        differ={
            # SEAN's.
            "launchAway", "launchUp", "shock", "uppercut", "dragonFireball", "liftUp", "tatumakiIn", "tatumakiOut",
            "flySide", "flySideWall", "twistSide", "rushAirHit", "airStun", "chuckToss", "chainPull", "inatuma",
            "airInatuma", "vanish",
            # SEAN's, clearing variable 14 first (PCs 2385, 2441, ...), their
            # counter checks taking B without a direction (0x2021) where his
            # take it with any; the crouching stop guard checks once less.
            "guard", "crouchGuard", "blockHeavy", "crouchBlockHeavy", "blockStop", "crouchBlockStop", "blockRapid",
            "crouchBlockRapid", "timeStopGuard", "crouchTimeStopGuard",
            # SEAN's, clearing 14 first (PC 2691), on one 26-tick display for
            # his 6 and 20.
            "airTimeStopGuard",
            # Ryuko's, rolling rand % 3 > 1 before the power (PC 1145, ...)
            # for her rand % 6 > 2 after the motion; the J attack hit without
            # her tests of variable 5 (PCs 828–831).
            "hitHeavy", "airHitHeavy", "jumpHit",
            # Ryuko's launch (raw −500, PC 2045), giving the striker no power
            # (PC 2037); its bounce clears 6, 5 and 14 (PCs 2048–2051).
            "launchDown", "slamBounce",
            # Ryuko's, clearing 13 (PC 2341) and holding 20 ticks first.
            "getUp",
            # SEAN's KO tests, beside an op 0x10 into KO RELOAD (72) with three
            # stocks (PC 775) and a test of global 3 for 10 into KO NORMAL CPU
            # (70, PC 776), which never passes; KO down with a 1-tick display
            # before its test (PC 975). The match enters KO RELOAD from the
            # op 0x10.
            "ko", "down",
            # SEAN's, testing variable 0 for 10 into Start KO 3 (44, PC 763),
            # which only his Start KO intro sets (PC 544), and 13 into make
            # hikari (77, PC 769), without clearing 14.
            "lose",
            # SEAN's, on 2-tick displays (PCs 2196–2197), not 5.
            "musicAttack",
            # SEAN's, without clearing variables (PCs 2081–2084).
            "chuckYo",
        },
        # Results: 勝ち (67) calls STAND DEMO (28) once (PC 748), shows four
        # poses and loops three from PC 758 (PCs 756, 761), its rand % 3 > 1
        # (PC 754) picking sound 5 or 10. The draw (81) calls 28 once (PC
        # 1029), spawns his flying double (81 + 6, PC 1030) and hides on image
        # 0 (PC 1032). Each first enters air demo (29) while airborne (op 0x16,
        # PCs 747, 1028). The darkening panel, Black (50). The Vs. intro:
        # 開始時 (30) jumps to 開始時 BR (32) for global 3 = 0 (PC 320), whose
        # first record jumps to Start KO (38, PC 363), a scene in which SEAN
        # beats him down and he takes 1000 life himself (PC 547). Authored:
        # the intro plays 開始時 BR past that jump, from the 50-tick display
        # its global 14 = 0 test (PC 364) keeps while KGT 13 holds global 14
        # at 10 (PC 365), through its spawns of Black and OP super Charge (46,
        # PCs 366–367) into Round 1 (34) + 3 (PC 369), which rises (PC 381)
        # and lands into Round 1 + 27 (slot 1, PC 399), calling STAND DEMO
        # once (PC 404); both play flattened.
        actions=dict(win=67, winStand=28, winLoop=(67, 12), draw=81, black=50, intro=(32, 3),
                     introLand=(34, 27)),
        flat={"intro", "introLand"},
        # 2001: the HUD face action 95 shows (PC 1085); 247: *name (83, PC
        # 1047).
        image_ids={2001, 247},
    ),
    "rario": dict(
        source=("47 RARIO", "4b0e8e17d17c7b3778e55925b20d8259fcab5a04179227ec722639c4839ed49f"),
        neutral={"idle": 1, "walk": 2, "backwalk": 3, "jump": 4, "land": 9,  # PC 46
                 "crouchEnter": 12, "crouch": 13, "stand": 14, "turn": 17, "crouchTurn": 18},
        twins=RARIO_TWINS,
        # His reactions play as ASTROMAN's but where noted:
        differ={
            # ASTROMAN's.
            "hit", "airHit", "hitHeavy", "airHitHeavy", "jumpHit", "drillDown", "dstToss", "twist", "hitPull",
            "launchDown", "launchAway", "sweep", "grabbed", "lose", "hitRapid", "airHitRapid", "rushAirHit", "fly",
            "shock", "chuckToss", "uppercut", "stun", "airStun", "dragonFireball", "liftUp", "tatumakiIn",
            "tatumakiOut", "fireLaunch", "flySide", "flySideWall", "twistSide", "gonMiss", "chuckUp", "twistSideHit",
            "vanish", "inatuma", "airInatuma", "icePunch", "airIcePunch", "chainPull", "guard", "crouchGuard",
            "airGuard", "blockHeavy", "crouchBlockHeavy", "airBlockHeavy", "blockStop", "crouchBlockStop",
            "blockRapid", "crouchBlockRapid", "airBlockRapid", "timeStopGuard", "crouchTimeStopGuard",
            "airTimeStopGuard",
            # Z-MEGA's: ASTROMAN's, its variable 8 test carrying 100 in r[7:9],
            # which a test doesn't read.
            "launchUp",
            # ASTROMAN's, clearing variable 5 (PCs 1529, 1513) where his clear 1.
            "bounceDown", "knockdown",
            # ASTROMAN's, on 12-, 8- and 10-tick displays, not three 10s.
            "getUp",
            # ASTROMAN's, launching straight up at raw −1820 (PCs 487, 500),
            # not back at −500/−1520.
            "ko", "koAgain",
            # Ryuko's KO DOWN without its slide (PC 641): he sinks through the
            # floor on eight 2-tick displays (PCs 509–516) and hides on a
            # 50-tick one (PC 517); its global 15 test is == 100, not > 99.
            "down",
            # TTRO's, holding 36 ticks (PC 1190), where ASTROMAN's hold 33.
            "hisoStop",
            # Z-MEGA's, without his op 0x20 roll.
            "musicAttack",
            # DoraEmon's, without clearing variables.
            "chuckYo",
        },
        # Results: 勝ち (50) calls Demo stand (22) once (PC 452), plays sound
        # 21 (PC 454) and loops three poses from PC 456 (PC 460); the draw
        # (57) calls 22 once (PC 537) and loops image 227 from PC 541 (PC
        # 542). Each first enters DEMO air (23) while airborne (op 0x16, PCs
        # 451, 536). The darkening panel, Black (36). The Vs. intro: 開始時
        # (24) jumps to 開始時 BR (26) for global 3 = 0 (PC 193), which, shows its
        # 50-tick display, as KGT 13 holds global 14 at 10 (PC 229), spawns
        # Black and OP super Charge (32, PCs 231–232) and enters Round 1 (27) +
        # 3 (PC 234), which hops (PC 246), hangs (PC 248) and hops again (PC
        # 251), landing into Round 1 + 19 (slot 1, PC 250).
        actions=dict(win=50, winStand=22, winLoop=(50, 6), draw=57, drawLoop=(57, 6), black=36),
        # 2001: the HUD face action 63 shows (PC 584); 235: *name (58, PC
        # 546).
        image_ids={2001, 235},
    ),
    "training": dict(
        source=("48 TRAINING", "6110badc3abe14d303bb3efd3303e3c7349d4c6819e278956e11263dee8ed6e9"),
        neutral={"idle": 1, "walk": 2, "backwalk": 3, "jump": 4, "land": 9,  # PC 54
                 "crouchEnter": 12, "crouch": 13, "stand": 14, "turn": 17, "crouchTurn": 18},
        twins=TRAINING_TWINS,
        # His reactions play as RARIO's but where noted: none clears variable
        # 14, which nothing of his sets or reads.
        differ={
            # RARIO's.
            "hit", "airHit", "hitHeavy", "airHitHeavy", "jumpHit", "drillDown", "dstToss", "twist", "hitPull",
            "launchDown", "launchUp", "launchAway", "sweep", "grabbed", "hitRapid", "airHitRapid", "rushAirHit", "fly",
            "shock", "chuckToss", "uppercut", "stun", "airStun", "dragonFireball", "liftUp", "tatumakiIn",
            "tatumakiOut", "fireLaunch", "flySide", "twistSide", "gonMiss", "chuckUp", "twistSideHit", "musicAttack",
            "icePunch", "airIcePunch", "chainPull", "hisoStop",
            # RARIO's, with nothing to clear.
            "getUp", "ko", "flySideWall", "chuckYo", "guard", "crouchGuard", "airGuard", "blockHeavy",
            "crouchBlockHeavy", "airBlockHeavy", "blockStop", "crouchBlockStop", "blockRapid", "crouchBlockRapid",
            "airBlockRapid", "timeStopGuard", "crouchTimeStopGuard", "airTimeStopGuard",
            # ASURA's, clearing variable 1 (PCs 1400, 1415).
            "bounceDown", "knockdown",
            # RARIO's, holding its last pose 1205 ticks (PC 416), not 0.
            "koAgain",
            # RARIO's, without its global 15 test.
            "down",
            # OS FENG's.
            "lose",
            # RARIO's, clearing no variables.
            "vanish",
            # Ryuko's, keeping 6.
            "inatuma",
            # RARIO's, clearing 8 and 5 first (PCs 1157–1158).
            "airInatuma",
        },
        # Results: 勝ち (34) calls Demo stand (22) three times (PC 366), plays
        # sound 19 (PC 368) and loops three poses from PC 370 (PC 374); the
        # draw (40) calls 22 three times (PC 446) and loops image 227 from PC
        # 450 (PC 451). Each first enters DEMO air (23) while airborne (op
        # 0x16, PCs 365, 445). He has no Black, and nothing of his darkens.
        # The Vs. intro: 開始時 (24) has no BR to jump to, as its op 0x1f on
        # global 3 sets nothing and tests nothing (r[5] 0, PC 220). In round 1
        # (PC 224) it shows its VS banners (31, PCs 227–228); it dashes back
        # and in on blank displays (PCs 229–232), spawns VS CHANGE (30, PC
        # 234) and stands 70 ticks (PC 235), then in round 1 (PC 238) enters
        # Round 1 (27), which leaps and lands into 27 + 18 (slot 1, PC 275),
        # and otherwise calls Demo stand four times (PC 240).
        actions=dict(win=34, winStand=22, winLoop=(34, 6), draw=40, drawLoop=(40, 6)),
        # 2001: the HUD face action 44 shows (PC 472).
        image_ids={2001},
    ),
}


def export_fighter(ryuko, ryuko_responses, key, source, neutral, twins, differ, actions, image_ids, aliases={},
                   flat=(), endless=()):
    data, c, p = player(*source)
    image_ids = set(image_ids)
    tables = player_tables(data, c, p, image_ids)
    # Giant's reactions open by testing his counter's variable 4 (op 0x1f ==
    # 100, PCs 723, 763, ...), which counter start (278) holds at 100 for its
    # window (PCs 4271–4282), to enter counter hit (279); most others clear it
    # (PCs 744, 788, ...). ERUS's also clear her Book's variable 2 or test it
    # at 10 (PCs 787, 1254, ...). GON's test it at 300, 200 and 100 (PCs 914–
    # 916, ...), one value for each of his counters; his BEAM Air adds 0 to it
    # (PC 1146), which changes nothing. SWW's rambu AIR sets it to 0 and then
    # tests it for 100 (PC 1722), which never passes, since the handler sets
    # before it compares (0x4138df–0x413962). YINAN's test it at 100 for BTK
    # S (314, PC 5552) or at 50 for Driver Shield df (412, PC 7488). ZAKU's
    # and PAC-HELO's test global 10 for 10 (PCs 751, 758, ...), as story's
    # select screen leaves it, into their mode select's Hit Mode (177, 178).
    # Each reaction maps to these records in order: [variable, or a global's
    # selector (0x80 up), value, the test's target or 0 for a set].
    counters = {}
    for own in set(tables["responses"]) - {0}:
        for pc in counter_records(p, own):
            record = p.records[pc]
            if record[5] == 4 and u16(record, 9) in ((50, 100, 200, 300) if record[4] == 0x44 else (10,)):
                counters.setdefault(own, []).append([record[4] if record[4] & 0x80 else record[4] & 0x3f,
                                                     u16(record, 9), u16(record, 1)])
            elif record[5] in (1, 5) and u16(record, 7) == 0 and (record[5] == 1 or u16(record, 9)):
                counters.setdefault(own, []).append([record[4] & 0x3f, 0, 0])
            elif record[5] == 2 and u16(record, 7) == 0:
                continue
            else:
                sys.exit(f"Unexpected counter record at {source[0]}'s PC {pc}; refusing to export.")
    for name, (r, z) in twins.items():
        if (gameplay(ryuko, r) == gameplay(p, z, counter_records(p, z))) == (name in differ):
            sys.exit(f"{source[0]}'s {name} ({z}) no longer matches the recorded comparison with Ryuko's {r}; "
                     "refusing to export.")
    # HIT UP tests variable 8 above 99 into the player's own HISA, as Ryuko's PC 921 enters hers (80),
    # whose counter records are HIT UP's, so the match takes them past the jump (Match.enterPending).
    hit_up, hisa = twins["launchUp"][1], twins["launchAway"][1]
    a = p.action(hit_up)
    test = next(r for r in p.records[a.start:a.end] if r[0] == 0x1f and r[4] == 0x48)
    if (test[5], u16(test, 9), u16(test, 1)) != (0x08, 99, hisa) or counters.get(hit_up) != counters.get(hisa):
        sys.exit(f"{source[0]}'s HIT UP no longer tests variable 8 into its HISA; refusing to export.")
    # Own reactions a response names where Ryuko's names a twin's other half.
    pairs = {r: z for r, z in twins.values()}
    if {own: r for r, own in zip(ryuko_responses, tables["responses"])
            if own and r in pairs and own != pairs[r]} != aliases:
        sys.exit(f"{source[0]}'s response table no longer pairs as recorded; refusing to export.")
    actions = dict(neutral, **{name: z for name, (_, z) in twins.items() if name not in TIMELINES}, **actions)
    # Its forward and back jumps, which the match draws by the direction
    # taken; TTRO's leave their takeoff for J RP (7) too.
    if [actions["walk"], actions["backwalk"], actions["jump"]] != [*tables["walks"], tables["jumps"][0]]:
        sys.exit(f"{key}'s walks and jump are no longer its default-action table's; refusing to export.")
    actions.update(jumpForward=tables["jumps"][1], jumpBack=tables["jumps"][2])
    if "jump" in flat:
        flat = {*flat, "jumpForward", "jumpBack"}
    # ANMC P's guards jump to their EX forms while variable 0 is 100 (op 0x1f
    # == 100, PCs 1970, 2015, ...): the same records showing his other costume.
    for name in GUARDS:
        action = p.action(twins[name][1])
        test = next((r for r in p.records[action.start:action.end] if r[0] == 0x1f and r[4] == 0x40 and r[5] == 4
                     and u16(r, 9) == 100), None)
        if test:
            actions[name + "Ex"] = u16(test, 1)
    # ZIRO's walks and YINAN's crouches alike jump past their action end to
    # their EX forms while variable 0 is 100 (PCs 38, 54, 494, 502, 511).
    for name, index in neutral.items():
        action = p.action(index)
        test = next((r for r in p.records[action.start:action.end] if r[0] == 0x1f and r[4] == 0x40 and r[5] == 4
                     and u16(r, 1) == index), None)
        if test and name != "idle":
            actions[name + "Ex"] = (index, test[3])
    # Demo stands jump to their EX stance alike while it holds the EX value:
    # SAKUYA's STAND DEMO to Skill1 (32, PC 296), SIN's and SOU's for 10.
    if "winStand" in actions:
        stand = p.action(actions["winStand"])
        test = next((r for r in p.records[stand.start:stand.end] if r[0] == 0x1f and r[4] == 0x40 and r[5] == 4), None)
        if test:
            actions["winStandEx"] = u16(test, 1)
    clips = pose_clips(p, c, actions, image_ids)
    # Its fall too, which a move's last jump still enters by its timeline.
    clips.update(pose_clips(p, c, dict(fall=tables["fall"]), image_ids))
    # ZENKA's and ALPHA's yowai forms: VS's select screen leaves global 1 at
    # 1000, so their 開始時 enters 開始時 yowai, which sets variable 14 to 10
    # (PCs 478, 479), and their clips' tests of it keep a body box that takes
    # more of each hit (their stands 179% and 200%, PCs 10–12) or play a copy
    # with such boxes (their jumps' takeoffs, fall and landing). The match
    # reads these while it holds.
    weak = pose_clips(p, c, {**actions, "fall": tables["fall"]}, image_ids, yowai=True)
    clips.update({name + "Yowai": frames for name, frames in weak.items() if frames != clips[name] and name not in flat})
    # Clips that play their action's flattened timeline, calls inlined.
    for name in flat:
        index, offset = actions[name] if isinstance(actions[name], tuple) else (actions[name], 0)
        clips[name] = flatten(p, c, index, offset=offset)["frames"]
        image_ids.update(f["image"] for f in clips[name] if f["image"] not in (0, 8191))
    # The moves play from their timelines: the actions of the command entries,
    # each with its level (header r[2]), which a cancel window compares.
    entries = tables["commands"]["entries"]
    moves = sorted({e[k] for e in entries for k in ("air", "near", "far", "crouch") if e[k]})
    levels = {i: p.records[p.action(i).start][2] for i in moves}
    # The scripted reactions, every response's hit effect and every object
    # the clips spawn; the moves, the guard reactions whose op 0x24 enters
    # COUNTER HIT, and the 開始時 a VS round plays. DoraEmon's jumps to Start
    # KO (PC 338), whose 38 + 18 spawns itself each tick until the objects
    # fill the engine's 1023 slots (0x406570); the select screen never offers
    # him in VS single (his flag is 0), so his isn't exported.
    guards = [name for name in GUARDS if not name.startswith("air")]
    own_timelines = {tables["responses"][i] for i in OWN_TIMELINES} - {0}
    # FB, FBB and FBH that copy hit heavy's, BEAM Stand's and HISA's records,
    # with their own smoke, sounds, rolls and displays, where Ryuko's jump to
    # hers (PCs 1444, 1446, 1449), and the aliases, copies of DOWN and J Att:
    # the match draws and rolls them as those.
    copies = [*(twins[name][1] for name in ("fb", "fbb", "fbh")
                if any(p.records[pc][0] == 0x0c for pc in range(p.action(twins[name][1]).start,
                                                                 p.action(twins[name][1]).end))), *aliases]

    # DRAGON Fireball (125), which the match plays as the uppercut (96), copies it where a player's
    # draws or cries otherwise: FENG's cries 12 (PC 1823), G Suneo's, YINAN's and AYA's show other
    # displays and Yo's last waits. Their op 0x1f records play from their own (counters).
    def records(index):
        out = []
        for pc in range(p.action(index).start + 1, p.action(index).end):
            record = bytearray(p.records[pc])
            if record[0] in ACTION_REFERENCES:
                start, end, at = ACTION_REFERENCES[record[0]]
                record[start:end] = bytes(end - start)
                if at is not None:
                    record[at] = 0
            if record[0] != 0x1f:
                out.append(bytes(record))
        return out
    if "dragonFireball" in twins and records(twins["dragonFireball"][1]) != records(twins["uppercut"][1]):
        copies.append(twins["dragonFireball"][1])
    # The neutral actions that roll, which the match takes: ALPHA's jumps past his voice (PCs 51, 83,
    # 108) and SOU's crouch into another blink (PC 290). The idle's interpreter rolls its own.
    rolling = [index for name, index in neutral.items() if name != "idle" and any(
        r[0] == 0x20 for r in p.records[p.action(index).start:p.action(index).end])]
    queue = [(i, 0) for i in [*(twins[name][1] for name in SCRIPTED + guards), *copies,
                              *filter(None, tables["response_effects"]), *moves, *(t for ops in counters.values() for _, _, t in ops if t),
                              *sorted(own_timelines), *([tables["start"]] if key != "dora" else []), *tables["jumps"],
                              *tables["walks"], tables["fall"], *rolling]]
    # The object the HUD face spawns, which the match makes for each player in the Vs. modes.
    if tables["faceHelper"]:
        queue.append(tuple(tables["faceHelper"]))
    # VS CHARGE, which the match makes for each player in free practice.
    queue.append((tables["charge"], 0))
    # The neutral actions' tests of a global before their first display, which the match takes as it
    # enters them: ZAKU's and PAC-HELO's of global 10 for 10, as story's select screen leaves it, from
    # 通常立ち into their mode select's stance (PC 3: 1 + 16, 1 + 15) and from their turns into
    # ボタンガード立ち (31, PCs 246, 250), which runs out.
    neutral_tests = {}
    for name, index in neutral.items():
        for record in p.records[p.action(index).start:p.action(index).end]:
            if record[0] == 0x0c:
                break
            event = decode_event(record)
            if event and event["op"] == "test" and event["selector"] >= 0x80:
                neutral_tests.setdefault(name, []).append(event)
                queue.append((event["action"], event["offset"]))
    # A move that jumps into one of the player's reactions enters it as the
    # match's: Giant's chuck ends in his FLY NO HIT (101, PC 3291). The match
    # skips the reaction's opening records, so a jump may pass only those: his
    # Drop P lend enters TWIS HIT + 12 (PC 5137).
    # ERUS INATUMA AIR, ICE Punch Air and HISO stop air run out into the heavy
    # air hit's launch (PCs 1582, 1390, 1488: 76 + 19, PC 823), which the
    # match enters at its age 6.
    for name in ("airInatuma", "airIcePunch", "airHisoStop"):
        jump = p.records[p.action(twins[name][1]).end - 1]
        launch = p.action(u16(jump, 1)).start + jump[3]
        if jump[0] != 0x0a or u16(jump, 1) != twins["airHitHeavy"][1] or p.records[launch][0] != 0x01 or sum(
                display_record(p, pc)["duration"] for pc in range(p.action(u16(jump, 1)).start, launch)
                if p.records[pc][0] == 0x0c) != 6:
            sys.exit(f"{source[0]}'s {name} no longer enters its heavy air hit's launch; refusing to export.")
    # A result's op 0x20 rolls and op 0x1f tests branch into their targets'
    # timelines, which the match plays from there, and its op 0x01 and
    # landing handler run from its own: G Suneo's 勝ち into Random win (52,
    # PC 696), ERUS's draw hop (PCs 701–707), KAY's win hop (PC 579), REMU's
    # flight (PC 651). So does an op 0x11: SOU's DEMO stand, which his win and
    # draw call, checks his life (PC 308).
    result_scripts = {}
    for result in ("win", "draw"):
        index, offset = actions[result] if isinstance(actions[result], tuple) else (actions[result], 0)
        events = flatten(p, c, index, offset=offset)["events"]
        if any(e["op"] in ("random", "test", "motion", "handler") and "resume" not in e or e["op"] == "life"
               for e in events):
            # Its landing handler too, though the result plays as a clip.
            queue += [(index, offset)] + [(e["action"], e["offset"]) for e in events
                                          if e["op"] == "handler" and e["action"]]
            result_scripts[result] = f"{index}+{offset}" if offset else str(index)
    reactions = set(pairs.values()) | set(aliases)
    scripts = flatten_queue(p, c, queue + spawned(clips), set(actions.values()), image_ids, reactions,
                            set(neutral.values()) | reactions, endless)
    # Clothes off and its 500 form run out into FLY NO HIT + 19 (Ryuko's PC
    # 1267), past its displays to its launch at age 6 (PC 1186), which the
    # match enters there.
    for name, script in scripts.items():
        if script["end"] == "jump" and script["next"] in reactions and int(name.split("+")[0]) not in reactions:
            target = p.action(script["next"])
            displays = [pc for pc in range(target.start, target.start + script["offset"]) if p.records[pc][0] == 0x0c]
            if displays and not (int(name.split("+")[0]) in own_timelines and script["next"] == twins["fly"][1]
                                 and p.records[target.start + script["offset"]][0] == 0x01
                                 and sum(display_record(p, pc)["duration"] for pc in displays) == 6):
                sys.exit(f"{source[0]}'s {name} enters a reaction past a display; refusing to export.")
    # The idle program's cues too: GIGI's sound 8 (PC 24).
    idle = p.action(1)
    # An empty sound (type 0) stops every sound (0x4034e0), as the scene plays any it lacks: TRAINING's
    # 開始時 ERROR cues his sound 0 (PC 256).
    sounds = export_sounds(c, key, {i for i in cued(clips, scripts) | {u16(r, 2) for r in p.records[idle.start:idle.end]
                                                                     if r[0] == 0x03} if c.sounds[i]["size"]})
    select = select_program(p, tables["selectFace"], image_ids)
    if key == "dora":
        # Authored: show his own name in VS only, after the TEAM branch — the
        # layout of SEAN's file his is reworked from (test at 1, call at 2).
        select["actions"]["83"] = [list(r) for r in p.records[p.action(83).start:p.action(83).end]]
        select["actions"]["84"][1] = select["actions"]["84"][2]
        select["actions"]["84"][2] = [4, 1, 83, 0, 0, 0, 0, 0, 224, 255, 171, 255, 0, 0, 0, 0]
        select["actions"]["85"][1] = [0] * 16
        # Keep the stock requirement during the wind-up; spend at the flash (age 75).
        fk = scripts["356"]
        cost = next(e for e in fk["events"] if e["op"] == "stock")
        fk["events"].insert(next(i for i, e in enumerate(fk["events"]) if e["t"] == 75),
                            {**cost, "t": 75})
        cost["add"] = 0
        fk["loopEvent"] += 1
        # Casting bodies still push, but take neither strikes nor grabs, including
        # follow-ups. A fragment replays the casting only while its frames are the
        # protected action's own records: the shared landing tail 305+46, which
        # 356+43 also lands through, is not — nor is 356's wind-up.
        # Authored (HPA-973): Twin Hammer's follow-up 254 is open again; the Fists
        # (327–332) take the one-tick guard boxes below, and 突進 (338–342) its own
        # 100-tick contact window instead of blanket protection.
        protected = {250, 252, 296, 297, 305, 306}
        casting = {frame["pc"] for name, script in scripts.items()
                   if "+" not in name and int(name) in protected
                   for frame in script["frames"]}
        for script in scripts.values():
            for frame in script["frames"]:
                if frame["pc"] in casting:
                    for body in frame.get("body", []):
                        body["kind"] &= ~6
        # Authored (HPA-973): 332 clears its body at PC 5656 and restores
        # only a pushbox at 5673. Use 330/331's matching pose bodies as
        # hurtboxes while retaining exactly the follow-up's own pushboxes.
        fists_bodies = {frame["image"]: frame["body"] for frame in scripts["327"]["frames"]
                        if frame["pc"] in (5615, 5617, 5628, 5635, 5641, 5652)}
        for name, script in scripts.items():
            if int(name.split("+")[0]) != 332:
                continue
            for frame in script["frames"]:
                reference = fists_bodies[frame["image"]]
                if frame["body"]:
                    frame["body"][0]["kind"] |= 2
                    frame["body"].extend(dict(body) for body in reference[1:])
                else:
                    frame["body"] = [dict(body, kind=body["kind"] & ~1) for body in reference]
        # Authored (HPA-973): COUNTER HIT takes K alone (B+C, 0x2060), not the
        # source's B+E pair, across every ground guard reaction.
        for name, script in scripts.items():
            if int(name.split("+")[0]) in (172, 174, 177, 179, 182, 184, 186, 188, 191, 193):
                for event in script["events"]:
                    if event["op"] == "command":
                        event["steps"] = [0x2060 if step == 0x2120 else step
                                          for step in event["steps"]]
        # Authored (HPA-973): each damaging Fists punch opens a guard shadow
        # with its exact geometry in a free box slot (kind 0x103, no damage)
        # until that punch slot's next box event: a strike box meeting it
        # cancels both sides, while his body between or outside punches stays
        # open. 225's own torso box is not a template — the shadow copies each
        # punch.
        for name, script in scripts.items():
            if int(name.split("+")[0]) not in (327, 328, 330, 331, 332):
                continue
            boxes = [event for event in script["events"]
                     if event["op"] == "box"]
            used = {event["slot"] for event in boxes}
            guard = next(slot for slot in range(1, 20) if slot not in used)
            for i, event in enumerate(boxes):
                if not event["damage"]:
                    continue
                script["events"].append(
                    dict(op="box", slot=guard, x=event["x"], y=event["y"],
                         w=event["w"], h=event["h"], kind=0x103, damage=0,
                         t=event["t"]))
                following = next(
                    (b for b in boxes[i + 1:] if b["slot"] == event["slot"]),
                    None,
                )
                if following and not following["damage"]:
                    script["events"].append(
                        dict(op="box", slot=guard, x=0, y=0, w=0, h=0, kind=0,
                             damage=0, t=following["t"]))
    images = export_images(
        c,
        key,
        image_ids,
        {140, 247} if key == "dora" else (),
        {8007} if key in ("zaku", "pachelo") else (),
    )
    if key == "dora":
        # A standard-height select portrait from his muscular pose; gameplay sprites stay native.
        face = image_rgba(c, 221)
        source_face = c.images[221]
        width, height = 207, 400
        portrait = bytearray()
        for y in range(height):
            for x in range(width):
                at = 4 * (y * source_face.height // height * source_face.width + x * source_face.width // width)
                portrait.extend(face[at:at + 4])
        write_if_changed(PUBLIC / "dora/140.png", rgba_png(width, height, portrait))
        nameplate = (ROOT / "art/dora/name.png").read_bytes()
        name_width, name_height = struct.unpack_from(">II", nameplate, 16)
        write_if_changed(PUBLIC / "dora/247.png", nameplate)
        for image in images:
            if image["index"] in (140, 247):
                # 140 keeps the source's flag 0 so the chosen palette recolours
                # it; 247's flag 1 already marked it own, as a name's should be.
                image.update(width=width if image["index"] == 140 else name_width,
                             height=height if image["index"] == 140 else name_height)
    if key == "zaku":
        # B.R. CHAOS's authored sign (HPA-770): the violet board composited
        # from his blank 8004 and HPA-1034's lettering, pinned image 8007 —
        # mode-select's pack only, never a native frame's.
        png, sign_width, sign_height = chaos_sign(c, image_ids)
        write_if_changed(PUBLIC / "zaku/8007.png", png)
        images.append(dict(index=8007, width=sign_width, height=sign_height, filename="zaku/8007.png", own=True))
        images.sort(key=lambda image: image["index"])
    if key == "pachelo":
        # B.R. LONG's authored sign (HPA-1251): the green board composited
        # from his blank 8004 and HPA-1034's lettering, pinned image 8007 —
        # mode-select's pack only, never a native frame's.
        png, sign_width, sign_height = long_sign(c, image_ids)
        write_if_changed(PUBLIC / "pachelo/8007.png", png)
        images.append(dict(index=8007, width=sign_width, height=sign_height, filename="pachelo/8007.png", own=True))
        images.sort(key=lambda image: image["index"])
    write_json(GENERATED / f"{key}.json", dict(source_sha256=hashlib.sha256(data).hexdigest(), images=images,
        sounds=sounds, clips=clips, **tables, scripts=scripts, resultScripts=result_scripts, twins=pairs, aliases=aliases,
        counters=counters, neutralTests=neutral_tests, select=select, palettes=export_palettes(c, image_ids),
        neutral={i: name for name, i in neutral.items()}, levels=levels,
        idle=dict(start=idle.start, end=idle.end, records=[list(r) for r in p.records[:idle.end]])))
    # Its type, so TypeScript needn't infer it from the JSON.
    write_if_changed(GENERATED / f"{key}.d.json.ts",
                     b"declare const data: import('../characters').FighterData;\nexport default data;\n")
    return len(images)


# SHUWA (HPA-1304), the authored fighter: no original file, so his data is
# RYUKO's export with his own drawings, effects and stats (art/shuwa/game;
# art/shuwa/README.md, "The game's spec", is the contract).
SHUWA = ROOT / "art/shuwa/game"
# His own sound numbers (HPA-1307 follow-up: spec.json's cues and the lamp's beep), clear of hers (1 to 47) and the
# grafts' (their donor's number plus 11000 to 14000).
OWN_SOUNDS = 20000
# The scripts his drawings were placed against first (art/shuwa/tools/
# donor_data.py's RYUKO): a donor image's reference placement is its first
# frame in these, then in her other scripts, then in her clips.
SHUWA_FIRST = ["178", "179", "180", "181", "182", "185", "186", "187", "188", "189", "191", "194", "196", "197", "200",
               "202"]


def script_key(action, offset=0):
    return f"{action}+{offset}" if offset else str(action)


def script_edges(script):
    """The actions a flattened script enters, as flatten_queue follows them: (key, spawned). A spawn makes an object;
    a jump, branch, call, handler or busy action stays with the script's owner."""
    out = [(script_key(script["next"], script.get("offset", 0)), False)] if script["end"] == "jump" else []
    for e in script["events"]:
        if e["op"] == "spawn":
            out += [(script_key(e["action"], e["offset"]), True)] * bool(e["action"])
            out += [(script_key(e["busy"], e["busyOffset"]), False)] * bool(e["busy"])
        elif e["op"] in ("handler", "random", "input", "test", "command") and e["action"]:
            out.append((script_key(e["action"], e["offset"]), False))
        elif e["op"] == "call":
            out.append((str(e["action"]), False))
        elif e["op"] in ("stock", "life") and e["target"]:
            out.append((script_key(e["target"], e["offset"]), False))
    return out


def fighter_scripts(scripts, roots):
    """The exported scripts the fighter's own timeline plays from the roots: every edge but a spawn."""
    seen, todo = set(), [str(root) for root in roots]
    while todo:
        key = todo.pop()
        if key in scripts and key not in seen:
            seen.add(key)
            todo += [target for target, spawned in script_edges(scripts[key]) if not spawned]
    return seen


def drop_frames(script, images):
    """The script without the frames that show these images, and the events in their ticks; later ticks move up."""
    cut, spans, frames = 0, [], []
    for f in script["frames"]:
        if f["image"] in images:
            spans.append((f["t"], f["t"] + f["duration"]))
            cut += f["duration"]
        else:
            frames.append(dict(f, t=f["t"] - cut))
    if not spans:
        return script

    def moved(t):
        return t - sum(end - start for start, end in spans if end <= t)

    events = [dict(e, t=moved(e["t"])) for e in script["events"] if not any(start <= e["t"] < end for start, end in spans)]
    if not frames or script["loop"] >= 0:
        sys.exit("SHUWA's drop leaves a script without frames or cuts a loop; refusing to export.")
    return dict(script, frames=frames, events=events)


def png_size(content):
    return struct.unpack(">II", content[16:24])


def placed(f, anchor, size, donor_size, ref):
    """Frame f showing a drawing (`anchor`, `size` from anchors.json) in place of a donor image of `donor_size` whose
    reference placement is `ref` (art/shuwa/README.md, "Placing a drawing"). An unflipped frame puts his anchor where
    the donor's reference point (w_d // 2 - rx, h_d - ry from the image's corner) stands. A frame the game draws flipped
    mirrors the image about its own centre, and the point on it, so each flipped axis re-solves the same landing for the
    mirrored anchor and mirrored reference."""
    (ax, ay), (w, h), (wd, hd), (rx, ry) = anchor, size, donor_size, ref
    dx = f["dx"] + rx + ax + wd % 2 - (w - w // 2) if f.get("flip_x") else w // 2 - ax + f["dx"] - rx
    dy = f["dy"] + ry + ay - hd if f.get("flip_y") else h - ay + f["dy"] - ry
    f.update(dx=dx, dy=dy, width=w, height=h)


def scale_life(script, life, donor_life):
    """Op 0x11's thresholds (native HP of the fighter's own bar) moved from the donor's life to his: RYUKO's 153 of
    510 (30%) is his 144 of 480. The sentinels 0 and 1 stay."""
    for e in script["events"]:
        if e["op"] == "life" and e["value"] > 1:
            e["value"] = e["value"] * life // donor_life


def graft(g, life, anchors, host_keys):
    """One move grafted from another fighter (spec.json `grafts`, art/shuwa/README.md, "Grafts"): the donor's scripts
    from its roots, renumbered into his tables (actions, images and sounds at `base` + the donor's number), with its
    patches, cut jumps, host actions and variables applied, its drawings placed against the donor's own images, and its
    levels and CPU entries. Returns (scripts, drawings {image: drawing}, donor images, sounds, levels, cpu)."""
    donor = json.loads((GENERATED / f"{g['donor']}.json").read_text(encoding="utf8"))
    base, roots = g["base"], [str(r) for r in g["actions"]]
    host = {int(a): b for a, b in g.get("host", {}).items()}
    cut = set(g.get("cut", []))
    variables = {int(a): b for a, b in g.get("variables", {}).items()}
    images = {int(m): d for m, d in g["images"].items()}
    src = json.loads(json.dumps(donor["scripts"]))
    for p in g.get("patch", []):
        events = src[p["script"]]["events"]
        match = {k: v for k, v in p.items() if k not in ("script", "set", "drop")}
        hits = [i for i, e in enumerate(events) if all(e.get(k) == v for k, v in match.items())]
        if not hits:
            sys.exit(f"SHUWA's {g['move']} patch {p} matches no event of {g['donor']}'s script; refusing to export.")
        for i in hits:
            events[i] = None if p.get("drop") else dict(events[i], **p["set"])
        src[p["script"]]["events"] = [e for e in events if e]

    def action(a):
        return host.get(a, base + a) if a else 0

    def cut_away(e):
        return any(e.get(k) in cut for k in ("action", "busy", "target") if e.get(k))

    for s in src.values():
        s["events"] = [e for e in s["events"] if not cut_away(e)]
    keys, todo = [], list(roots)
    while todo:
        key = todo.pop(0)
        if key in keys:
            continue
        if key not in src:
            sys.exit(f"SHUWA's {g['move']} reaches {g['donor']}'s {key}, which is not exported; refusing to export.")
        keys.append(key)
        for target, _ in script_edges(src[key]):
            a, _, o = target.partition("+")
            if int(a) not in host:
                todo.append(target)
            elif script_key(host[int(a)], int(o or 0)) not in host_keys:
                sys.exit(f"SHUWA's {g['move']} host action for {g['donor']}'s {target} is not his; refusing to export.")
    # The donor's reference placements: first in the grafted scripts, then its other scripts, then its clips.
    refs = {}
    for s in [donor["scripts"][k] for k in keys] + list(donor["scripts"].values()) + list(donor["clips"].values()):
        for f in s["frames"] if isinstance(s, dict) else s:
            refs.setdefault(f["image"], (f["dx"], f["dy"]))
    sizes = {i["index"]: i for i in donor["images"]}
    out, drawings, shown, sounds = {}, {}, {}, {}
    for key in keys:
        s = src[key]
        a, _, o = key.partition("+")
        if s["end"] == "jump":
            s["next"] = action(s["next"])
        for e in s["events"]:
            for k in ("action", "busy", "target"):
                if e.get(k):
                    e[k] = action(e[k])
            if e["op"] in ("variable", "add") and e["index"] in variables:
                e["index"] = variables[e["index"]]
            if e["op"] == "test" and 0x40 <= e["selector"] < 0x80 and e["selector"] & 0x3F in variables:
                e["selector"] = 0x40 | variables[e["selector"] & 0x3F]
            if e["op"] == "sound":
                sounds[base + e["index"]] = e["index"]
                e["index"] += base
            if e["op"] == "hold":
                sys.exit(f"SHUWA's {g['move']} holds a pose from {g['donor']}'s table; refusing to export.")
        scale_life(s, life, donor["life"])
        for f in s["frames"]:
            m = f["image"]
            if m in (0, 8191):
                continue
            f.update(image=base + m, packed_image=base + m)
            if m in images:
                d = images[m]
                placed(f, anchors[d]["anchor"], anchors[d]["size"], (sizes[m]["width"], sizes[m]["height"]), refs[m])
                drawings[base + m] = d
            else:
                shown[base + m] = dict(sizes[m], index=base + m, own=True)
        out[script_key(action(int(a)), int(o or 0))] = s
    levels = {str(action(int(r))): g.get("level", donor["levels"].get(r)) for r in roots}
    if None in levels.values():
        sys.exit(f"SHUWA's {g['move']} roots {roots} need a level; refusing to export.")
    entry = {int(a): b for a, b in g.get("cpu", {}).items()}
    cpu = [dict(c, steps=[dict(t, command=entry.get(t["command"], 0)) for t in c["steps"]]) for c in donor["cpu"]
           if any(t["command"] in entry for t in c["steps"]) and all(not t["command"] or t["command"] in entry for t in c["steps"])]
    by_index = {x["index"]: x for x in donor["sounds"]}
    sounds = [dict(by_index[n], index=i) for i, n in sorted(sounds.items())]
    return out, drawings, shown, sounds, levels, cpu


# His own moves' drawings that no donor image shows take image numbers from here up (HPA-1359), clear of the donor's
# (under 10000), the script swaps' (10000 + the donor's) and the grafts' (11000 to 14999).
OWN_IMAGES = 20000
# The events a move of his own may write (moves.json): each op's fields as decode_event gives them, with the value a
# move that leaves the field out gets.
MOVE_EVENTS = {
    "window": dict(mode=0, type=0, min=0, max=0, action=0),
    "variable": dict(index=0, value=0),
    "handler": dict(slot=0, action=0, offset=0),
    "sound": dict(index=0),
    "responses": dict(ids=[0] * 6),
    "box": dict(slot=0, x=0, y=0, w=0, h=0, kind=0, damage=0),
    "motion": dict(ax=0, vx=0, vy=0, ay=0, flags=0),
    "power": dict(selfLife=0, selfPower=0, otherLife=0, otherPower=0),
    "spawn": dict(flags=0, action=0, offset=0, x=0, y=0, slot=0, z=0, busy=0, busyOffset=0),
    "screen": dict(fader=None, x=None, y=None),
    "command": dict(action=0, offset=0, window=0, steps=[]),
    "test": dict(selector=0, compare=0, value=0, action=0, offset=0),
}
BODY_FIELDS = ("x", "y", "w", "h", "kind", "taken")


def own_moves(spec, anchors, images, sizes):
    """His own moves (moves.json; art/shuwa/README.md, "His own moves"): each a script written for him, in place of the
    donor's script under the same key or under a key of its own. Its frames show his drawings, each placed by its
    anchor (`at` moves the anchor off his position point: x forward, y down, source px) with the body boxes it names;
    its events are its own, in the export's shape. `images` {drawing: image} are the numbers his drawings already
    show under; a drawing no donor image shows takes the next number from OWN_IMAGES. An object's frame (ULTRA SLASH's
    ring, HPA-1360) shows `image`, one of the donor's image numbers (his `fx` redraws keep their size, `sizes`), placed
    by the export's own `dx`, `dy` instead. `freeze: "hold"` marks an object that holds through a super's freeze.
    Returns (scripts, {image: drawing} for the new numbers)."""
    ids, new, out = dict(images), {}, {}
    for key, move in spec["moves"].items():
        frames, t = [], 0
        for f in move["frames"]:
            body = [b for name in f["body"] for b in (spec["bodies"][name] if isinstance(name, str) else [name])]
            if "image" in f:
                if f["image"] not in sizes or "draw" in f or "at" in f or not {"dx", "dy"} <= set(f):
                    sys.exit(f"SHUWA's move {key} shows image {f['image']}, which is not one of RYUKO's images, "
                             "also names a drawing or lacks its dx and dy; refusing to export.")
                image, (w, h), dx, dy = f["image"], sizes[f["image"]], f["dx"], f["dy"]
            else:
                d = f["draw"]
                if d not in anchors:
                    sys.exit(f"SHUWA's move {key} shows {d}, which has no anchor; refusing to export.")
                if d not in ids:
                    ids[d] = OWN_IMAGES + len(new)
                    new[ids[d]] = d
                (ax, ay), (w, h), (x, y) = anchors[d]["anchor"], anchors[d]["size"], f.get("at", (0, 0))
                image, dx, dy = ids[d], w // 2 - ax + x, h - ay + y
            frames.append(dict(pc=0, image=image, packed_image=image, duration=f["ticks"], dx=dx, dy=dy, flip_x=False,
                               flip_y=False, ignore_facing=False, extra_bytes="", width=w, height=h, t=t,
                               body=[dict(zip(BODY_FIELDS, b)) for b in body]))
            t += f["ticks"]
        # A move that holds its last frame (until a landing ends it) ends on a 0-tick frame, as the donor's air
        # attacks do, and its last events may come on that frame.
        hold = move.get("end") == "hold"
        if hold != (frames[-1]["duration"] == 0) or any(f["duration"] <= 0 for f in frames[:-1]):
            sys.exit(f"SHUWA's move {key} must end on a 0-tick frame if and only if it holds (end: hold), with no "
                     "other 0-tick frame; refusing to export.")
        events = []
        for e in move["events"]:
            shape = MOVE_EVENTS.get(e["op"])
            if shape is None or set(e) - set(shape) - {"op", "t"} or not 0 <= e["t"] <= t - (not hold):
                sys.exit(f"SHUWA's move {key} has an event the exporter cannot take: {e}; refusing to export.")
            events.append(dict(op=e["op"], **{**shape, **{k: v for k, v in e.items() if k != "op"}}))
        # An object that holds through a super's freeze (rules/freeze.ts), as the cast's shots do.
        if move.get("freeze", "hold") != "hold":
            sys.exit(f"SHUWA's move {key} has freeze {move['freeze']!r}; only \"hold\" is known; refusing to export.")
        # sorted by tick, keeping the written order within one (a tick's tests first, responses before a box)
        out[key] = dict(loop=-1, end="hold" if hold else "end", next=None, frames=frames,
                        events=sorted(events, key=lambda e: e["t"]), **({"freeze": "hold"} if "freeze" in move else {}))
    return out, new


def export_authored(ryuko, roots):
    """SHUWA's shuwa.json and his images under public/assets/shuwa/: RYUKO's export (`ryuko`, as main() writes it)
    with spec.json's stats, command table, drawings, effects, blanks, drops and cut input checks, the moves grafted from
    other fighters, his lamp's clock and his colour swaps. `roots` are the actions her own timeline plays besides her
    moves (main()'s queue without the moves and hit effects)."""
    spec = json.loads((SHUWA / "spec.json").read_text(encoding="utf8"))
    anchors = json.loads((SHUWA / "anchors.json").read_text(encoding="utf8"))
    data = json.loads(json.dumps(ryuko))
    scripts, clips = data["scripts"], data["clips"]
    life = spec["stats"]["life"]
    for s in scripts.values():
        scale_life(s, life, ryuko["life"])
    # The moves grafted from other fighters, added to her scripts before the command table names them.
    grafted, grafted_keys, graft_images, graft_cpu = {}, set(), {}, []
    for g in spec["grafts"]:
        # A host action is one of her scripts or one of the engine's own states (her landing, 9, is a clip).
        moved, drawn, shown, sounds, levels, cpu = graft(g, life, anchors, set(scripts) | set(data["neutral"]))
        if clash := sorted(set(moved) & set(scripts)) + sorted({x["index"] for x in sounds} & {x["index"] for x in data["sounds"]}):
            sys.exit(f"SHUWA's {g['move']} numbers {clash} are taken; refusing to export.")
        scripts.update(moved)
        grafted_keys.update(moved)
        grafted.update(drawn)
        graft_images.update(shown)
        data["sounds"] += sounds
        data["levels"].update(levels)
        graft_cpu += cpu
    # His own moves (HPA-1359, moves.json): scripts written for him, in place of hers under the same keys, so her
    # command table, chains and CPU reach them. A drawing an image of hers or a graft's already shows keeps that number.
    shows = {}
    for m, d in sorted([(int(m), d) for m, d in spec["images"].items()] + list(grafted.items())):
        shows.setdefault(d, m)
    sizes = {i["index"]: (i["width"], i["height"]) for i in ryuko["images"]}
    written, move_images = own_moves(json.loads((SHUWA / spec["moves"]).read_text(encoding="utf8")), anchors, shows,
                                     sizes)
    scripts.update(written)
    targets = set(scripts) | set(data["neutral"])
    if lost := sorted({f"{key} {e['op']} {script_key(e['action'], e['offset'])}" for key, s in written.items()
                       for e in s["events"] if e["op"] in ("handler", "command", "test", "spawn") and e["action"]
                       and script_key(e["action"], e["offset"]) not in targets}):
        sys.exit(f"SHUWA's moves reach {lost}, which he lacks; refusing to export.")
    # The command table: kept entries keep their numbers, new ones take theirs from spec.json, the rest take entry
    # 21's inert shape. A removed move's entry (`swallow`) keeps its motion but enters nothing: matched in a stance
    # her move had, it ends the scan (commands.ts), so the shorter motions inside it do nothing too (HPA-1356).
    entries = data["commands"]["entries"]
    commands = spec["commands"]
    stances = ("air", "near", "far", "crouch")
    for n in range(1, len(entries) + 1):
        if n in commands["swallow"]:
            e = ryuko["commands"]["entries"][n - 1]
            entries[n - 1] = dict(e, **dict.fromkeys(stances, 0), swallows=[k for k in stances if e[k]])
        elif n not in commands["keep"]:
            entries[n - 1] = dict(ryuko["commands"]["entries"][20], **commands["new"].get(str(n), {}))
        entries[n - 1].update(name=commands["names"].get(str(n), entries[n - 1]["name"]),
                              steps=commands["steps"].get(str(n), entries[n - 1]["steps"]))
    moves = {e[k] for e in entries for k in ("air", "near", "far", "crouch") if e[k]} | {174}
    # His CPU: RYUKO's table without the entries that press a command whose move of hers he lacks (one he gives a new
    # move, or one he does not keep), then the new moves' own entries (spec.json's and the grafted fighters').
    kept = set(commands["keep"])
    data["cpu"] = [c for c in data["cpu"] if all(not t["command"] or t["command"] in kept for t in c["steps"])] \
        + spec["cpu"] + graft_cpu
    if missing := sorted(m for m in moves if str(m) not in scripts):
        sys.exit(f"SHUWA's moves {missing} are not RYUKO's scripts; refusing to export.")
    # The input checks (op 0x16) that jump to actions he lacks: her intro's down-held jump to Chage Character (37),
    # which sets variable 0 to 10, her EX mode.
    cut_inputs = set(spec["cutInputs"])
    for script in scripts.values():
        script["events"] = [e for e in script["events"] if not (e["op"] == "input" and e["action"] in cut_inputs)]
    own = fighter_scripts(scripts, [*roots, *moves])
    if reached := sorted({k for k in own if int(k.split("+")[0]) in cut_inputs}):
        sys.exit(f"SHUWA still reaches {reached}, which spec.json's cutInputs cuts; refusing to export.")
    for action, images in spec["drop"].items():
        for key in fighter_scripts(scripts, [action]):
            scripts[key] = drop_frames(scripts[key], set(images))
    # Each donor image's reference placement (art/shuwa/README.md, "Placing a drawing"), from her unchanged export.
    refs = {}
    for s in [ryuko["scripts"][k] for k in SHUWA_FIRST] + list(ryuko["scripts"].values()) + list(ryuko["clips"].values()):
        for f in s["frames"] if isinstance(s, dict) else s:
            refs.setdefault(f["image"], (f["dx"], f["dy"]))
    idle = [bytearray(r) for r in data["idle"]["records"]]
    for r in idle:
        if r[0] == 0x0c:
            refs.setdefault(u16(r, 3) & 8191, (s16(r, 5), s16(r, 7)))
    drawings = {int(m): d for m, d in spec["images"].items()}
    if clash := sorted(set(grafted) & set(drawings)):
        sys.exit(f"SHUWA's grafted images {clash} are numbers of hers; refusing to export.")
    swaps = {}
    for key, images in spec["scriptImages"].items():
        for k in fighter_scripts(scripts, [key]):
            swaps.setdefault(k, {}).update({int(m): d for m, d in images.items()})
    for (m, d) in {(m, d) for images in swaps.values() for m, d in images.items()}:
        drawings[10000 + m] = d
    drawings.update(move_images)


    def place(f, donor, image):
        placed(f, anchors[drawings[image]]["anchor"], anchors[drawings[image]]["size"], sizes[donor], refs[donor])

    for key, s in scripts.items():
        if key in grafted_keys or key in written:  # placed against their own donors (graft), or by his anchors
            continue
        for f in s["frames"]:
            donor = f["image"]
            if donor in swaps.get(key, {}):
                f.update(image=10000 + donor, packed_image=10000 + donor)
            if f["image"] in drawings:
                place(f, donor, f["image"])
    for f in [f for frames in clips.values() for f in frames]:
        if f["image"] in drawings:
            place(f, f["image"], f["image"])
    # Held poses (op 0x07) draw from the image's corner (heldPlacement), so they keep her corner offsets, moved by
    # the drawing's anchor against the donor's: her reference point, (w//2 - rx, h - ry), where she shows the image
    # in her own frames, else the image's bottom centre.
    for f in data["held"]:
        if (image := f["image"]) in drawings:
            (ax, ay), (w, h) = anchors[drawings[image]]["anchor"], anchors[drawings[image]]["size"]
            (wd, hd), (rx, ry) = sizes[image], refs.get(image, (0, 0))
            f.update(dx=f["dx"] + wd // 2 - rx - ax, dy=f["dy"] + hd - ry - ay, width=w, height=h)
    for r in idle:
        if r[0] == 0x0c and (u16(r, 3) & 8191) in drawings:
            f = dict(image=u16(r, 3) & 8191, dx=s16(r, 5), dy=s16(r, 7))
            place(f, f["image"], f["image"])
            struct.pack_into("<hh", r, 5, f["dx"], f["dy"])
    data["idle"]["records"] = [list(r) for r in idle]
    # His files: the drawings, his effects (the donor image's size, so her offsets and boxes stay true), the blanks
    # and the HUD face.
    files = {}
    for image, d in drawings.items():
        files[image] = (SHUWA / f"drawings/{d}.png").read_bytes()
        if png_size(files[image]) != tuple(anchors[d]["size"]):
            sys.exit(f"SHUWA's drawing {d} is not the size anchors.json gives; refusing to export.")
    for image in spec["fx"]:
        files[image] = (SHUWA / f"fx/{image}.png").read_bytes()
        if png_size(files[image]) != sizes[image]:
            sys.exit(f"SHUWA's fx/{image}.png is not RYUKO's image {image}'s size; refusing to export.")
    for image in spec["blank"]:
        w, h = sizes[image]
        files[image] = rgba_png(w, h, bytes(w * h * 4))
    for image in spec["ui"]["hudFaceImages"]:
        files[image] = (SHUWA / spec["ui"]["hudFace"]).read_bytes()
    for image, d in grafted.items():
        files[image] = (SHUWA / f"drawings/{d}.png").read_bytes()
    # The select screen (HPA-1308): her select face's portrait (419) and her *NAME's lettering (464, which the HUD shows
    # too) are his.
    if clash := sorted({419, 464} & set(files)):
        sys.exit(f"SHUWA's spec maps {clash}, his select portrait and name; refusing to export.")
    files[419] = (SHUWA / spec["ui"]["portrait"]).read_bytes()
    files[464] = (SHUWA / spec["ui"]["name"]).read_bytes()
    # Every image his own timeline, clips, held poses and idle program show is his (images 0 and 8191 are the
    # source's blank displays). The black clip is the super darkening's panel (image 294), an object of hers.
    shown = {f["image"] for k in own for f in scripts[k]["frames"]}
    shown |= {f["image"] for name, frames in clips.items() if name != "black" for f in frames}
    shown |= {h["image"] for h in data["held"]}
    shown |= {u16(r, 3) & 8191 for r in idle if r[0] == 0x0c}
    if unmapped := sorted(shown - set(files) - set(graft_images) - {0, 8191}):
        sys.exit(f"SHUWA shows RYUKO's images {unmapped}, which spec.json does not map; refusing to export.")
    (PUBLIC / "shuwa").mkdir(exist_ok=True)
    for image, content in files.items():
        write_if_changed(PUBLIC / f"shuwa/{image}.png", content)
    # His drawings and portrait take his colour schemes (palettes below); his effects, blanks, HUD face and lettering
    # keep their own colours.
    schemed = set(drawings) | set(grafted) | {419}
    own_images = [dict(index=i, width=png_size(c)[0], height=png_size(c)[1], filename=f"shuwa/{i}.png",
                       **({} if i in schemed else {"own": True})) for i, c in files.items()]
    data["images"] = sorted([i for i in ryuko["images"] if i["index"] not in files] + own_images + list(graft_images.values()),
                            key=lambda i: i["index"])
    # The lamp (HPA-1356) is a three-minute clock that the match runs (src/game/rules/clock.ts). It keeps the minutes
    # gone, `step` each, in his variable `variable`: 0 full, step * (minutes - 1) red (the last minute, and always at
    # low life), step * minutes dark. A skill or super pressed on a dark lamp plays RECHARGE (`empty`, ZOMA's reload,
    # which sets it back to 0) instead; the first one begun on a full lamp starts the clock. While the lamp is red,
    # the beams' low-life op 0x11s (`strong`) jump to their stronger forms, and `boost`'s shots hit harder (percent,
    # applied by the match). A landed Chuck (`refund`) gives a minute back.
    lamp = spec["lamp"]
    var, step, minutes = lamp["variable"], lamp["step"], lamp["minutes"]

    def insert(key, event):  # first in its tick, so no jump of that tick skips it (the Chuck's 197 tests at 0)
        events = scripts[key]["events"]
        at = next((i for i, e in enumerate(events) if e["t"] >= event["t"]), len(events))
        scripts[key]["events"] = events[:at] + [event] + events[at:]

    def lamp_test(value, action, offset, t):
        return dict(op="test", selector=0x40 | var, compare=1, value=value, action=action, offset=offset, t=t)

    if missing := sorted(k for k in [*lamp["skills"], *lamp["strong"], *lamp["boost"], *lamp["refund"]] if k not in scripts):
        sys.exit(f"SHUWA's lamp names {missing}, which he lacks; refusing to export.")
    for key in lamp["skills"]:  # before a super pays its stock
        scripts[key]["events"].insert(0, lamp_test(step * minutes, lamp["empty"], 0, 0))
    for key in lamp["strong"]:
        events = scripts[key]["events"]
        lows = [i for i, e in enumerate(events) if e["op"] == "life" and e["below"]]
        if len(lows) != 1:
            sys.exit(f"SHUWA's lamp finds {len(lows)} low-life checks in {key}, not one; refusing to export.")
        low = events[lows[0]]
        events.insert(lows[0], lamp_test(step * (minutes - 1), low["target"], low["offset"], low["t"]))
    for key, t in lamp["refund"].items():
        insert(key, dict(op="add", index=var, value=-step, t=t))
    data["lamp"] = dict(variable=var, step=step, minutes=minutes, minute=lamp["minute"],
                        skills=sorted(int(k) for k in lamp["skills"]), boost=lamp["boost"])
    # His drawings carry the lamp on his chest, which scene.ts recolours by the swap the clock picks (red as it blinks
    # red, dark once it runs out): each named swap's colour pairs, on every drawing of his.
    data["swaps"] = dict(images=sorted(set(drawings) | set(grafted)),
                         colors={name: [[int(a, 16), int(b, 16)] for a, b in pairs.items()]
                                 for name, pairs in spec["swaps"].items()})
    data["levels"].update(spec["levels"])
    # His eight colour schemes (ui/palettes.json, HPA-1306): each colour his drawings and portrait use, in all eight.
    # Her rows stay for the images of hers he still shows (her objects); his win where a colour is in both.
    table = json.loads((SHUWA / spec["ui"]["palettes"]).read_text(encoding="utf8"))["colors"]
    rows = [[int(c, 16) for c in row] for row in table.values()]
    data["palettes"] = [r for r in ryuko["palettes"] if r[0] not in {row[0] for row in rows}] + rows
    # His voice and sounds (HPA-1307): spec.json's `sounds` maps one of her sound numbers (or a graft's renumbered one)
    # to his clip in sound/, which every cue of that number then plays. A number he shares with moves that keep it is
    # a cue instead: `cues` puts a clip on one tick of one script (or one frame of a clip, "clip:<name>"), in place of
    # the sound it names or on top of the tick's own. His own sounds are numbered from OWN_SOUNDS; the lamp's beep, which
    # the clock cues on each red blink (rules/clock.ts), comes last.
    if unknown := sorted(int(n) for n in spec["sounds"] if int(n) not in {s["index"] for s in data["sounds"]}):
        sys.exit(f"SHUWA's sounds name {unknown}, which no sound of his has; refusing to export.")
    for sound in data["sounds"]:
        if clip := spec["sounds"].get(str(sound["index"])):
            sound["filename"] = f"sounds/shuwa-{sound['index']}.wav"
            write_if_changed(PUBLIC / sound["filename"], (SHUWA / "sound" / clip).read_bytes())
    his_sounds = {}

    def his_sound(clip):
        if clip not in his_sounds:
            index = his_sounds[clip] = OWN_SOUNDS + len(his_sounds)
            data["sounds"].append({"index": index, "filename": f"sounds/shuwa-{index}.wav"})
            write_if_changed(PUBLIC / f"sounds/shuwa-{index}.wav", (SHUWA / "sound" / clip).read_bytes())
        return his_sounds[clip]

    for cue in spec["cues"]:
        index, old = his_sound(cue["clip"]), cue.get("replace")
        for target, t in cue["at"].items():
            frames = clips.get(target[5:]) if target.startswith("clip:") else None
            if target not in scripts and not (frames and t < len(frames)):
                sys.exit(f"SHUWA's cue {cue['clip']} names {target} at {t}, which he lacks; refusing to export.")
            events = scripts[target]["events"] if frames is None else frames[t].setdefault("events", [])
            same = [e for e in events if e["op"] == "sound" and e["index"] == old and (frames or e["t"] == t)]
            if old is not None and not same:
                sys.exit(f"SHUWA's cue {cue['clip']} finds no sound {old} at {target} {t}; refusing to export.")
            if old is not None:
                for e in same:
                    e["index"] = index
            elif frames is not None:
                events.append(dict(op="sound", index=index))
            else:
                events.insert(next((i for i, e in enumerate(events) if e["t"] > t), len(events)),
                              dict(op="sound", index=index, t=t))
    data["lamp"]["beep"] = his_sound(spec["lamp"]["beep"])
    # His select programs (seat 42, select.ts): her select face (67, the portrait sliding in) and *NAME (66). Her
    # TEAM VS card (68, images 465 and 466, which her face jumps to at global 3 = 100) is not his: TEAM VS keeps his
    # seat shut, and the jump is zeroed so nothing reaches it.
    select = {k: [list(r) for r in v] for k, v in ryuko["select"]["actions"].items() if k != "68"}
    for r in select["67"]:
        if r[0] == 0x1f and r[1:3] == [68, 0]:
            r[1] = 0
    if shown := {u16(bytes(r), 3) & 8191 for v in select.values() for r in v if r[0] == 0x0c} - {419, 464}:
        sys.exit(f"SHUWA's select programs show her images {sorted(shown)}; refusing to export.")
    # No story (an empty scenario): his story and B.R. seats wait for TOPPA.
    data.update(spec["stats"], select=dict(ryuko["select"], actions=select), scenario=[], resultScripts={}, aliases={},
                counters={}, neutralTests={}, twins={str(r): r for r, _ in ZOMA_TWINS.values()})
    write_json(GENERATED / "shuwa.json", data)
    write_if_changed(GENERATED / "shuwa.d.json.ts",
                     b"declare const data: import('../characters').FighterData;\nexport default data;\n")
    return len(files)


def main():
    source = RESEARCH / "extracted/01 RYUKO.PLAYER"
    if not source.exists():
        sys.exit("Missing handoff. Place scwu-web-handoff/ beside package.json, then run bun run assets.")
    data = source.read_bytes()
    digest = hashlib.sha256(data).hexdigest()
    if digest != "eebe0b11418c9576da84541a155d99ab6897c6bf3ababa0980b3ec2f5cd54640":
        sys.exit("Ryuko source hash differs from the verified handoff; refusing to export.")
    c = Container(data)
    p = Program(c)
    for folder in (PUBLIC / "ryuko", GENERATED, FIXTURES):
        folder.mkdir(parents=True, exist_ok=True)
    # The engine's own states, from her default-action table (+0x757a), and
    # the jumps' landing handler (slot 1 → 9, PC 43).
    neutral = {
        "idle": 1, "walk": 2, "backwalk": 3, "jump": 4, "land": 9,
        "crouchEnter": 18, "crouch": 19, "stand": 20, "turn": 23, "crouchTurn": 24,
    }
    # Pose clips for what the match draws from clips: neutral, victim and
    # result actions.
    actions = {
        **neutral,
        "guard": 149, "crouchGuard": 151, "airGuard": 153,
        "blockHeavy": 154, "crouchBlockHeavy": 156, "airBlockHeavy": 158,
        "hit": 73, "airHit": 74, "hitHeavy": 75, "airHitHeavy": 76, "jumpHit": 77, "drillDown": 135,
        "blockRapid": 163, "crouchBlockRapid": 165, "airBlockRapid": 167,
        "timeStopGuard": 168, "crouchTimeStopGuard": 170, "airTimeStopGuard": 172,
        "dstToss": 129, "dstTossSpin": 130, "dstTossSpin2": 131,
        "twist": 85, "twisting": 86, "twisting2": 87,
        "hitPull": 121, "blockStop": 159, "crouchBlockStop": 161,
        "launchDown": 123, "slamBounce": 124, "bounceDown": 147,
        "launchUp": 81, "launchAway": 80, "sweep": 79, "chuckToss": 132, "uppercut": 96,
        # 'ヒット DRAGON Yinan': the uppercut's rise, straight up (PC 1715);
        # 'ヒット  Tatumaki <<' and '>>', hops in and out (PCs 1217, 1240).
        "liftUp": 126, "tatumakiIn": 99, "tatumakiOut": 100,
        # 'ヒット Fire HISA', HISA burning; 'ヒット hisa fly side' and 'Chuck Twis
        # side', flying flat out (spinning in 93) to the walls their slot 4
        # handlers hit, 95 and 94; 'Chuck GON MISS', a float into HISA.
        "fireLaunch": 104, "flySide": 91, "flySideWall": 95, "twistSide": 136, "twistSideHit": 92, "twistFly": 93, "twistWall": 94,
        "gonMiss": 137,
        # 'Chuck up', thrown straight up into a knockdown (PCs 1825, 1824).
        "chuckUp": 134,
        # 'GIANT!! MUSIC ATTACK', a looped daze; 'Chuck 消える', vanished into
        # a fight cloud.
        "musicAttack": 133, "vanish": 143,
        # 'ヒット ERUS INATUMA', which calls its rp (119) seven times (PC 1554);
        # 'ヒット ICE Punch' and its air form, the same 42 ticks frozen blue.
        "inatuma": 118, "inatumaRp": 119, "icePunch": 106, "airIcePunch": 107,
        # 'ヒット HISO stop' and its air form, held 36 ticks under HISO HEAD OBJ
        # (408), then sliding or falling as ICE Punch's do.
        "hisoStop": 113, "airHisoStop": 114,
        # 'ヒット Chain pull back', pulled up toward the striker into a
        # knockdown (PCs 1337, 1341).
        "chainPull": 105,
        # 'Chuck Yo', flying flat out to the wall its slot 4 handler hits, 95.
        "chuckYo": 140,
        "grabbed": 128,
        "knockdown": 146, "getUp": 145,
        "ko": 60, "koAgain": 61, "down": 62, "win": 57, "winStand": 58, "draw": 65,
        # Action 43 'Black', the super darkening the round intro spawns.
        "black": 43,
    }
    # 2000–2002: the HUD faces action 70 shows (EX mode cycles them, PCs 712–730).
    image_ids = {419, 464, 2000, 2001, 2002}
    tables = player_tables(data, c, p, image_ids)
    # Her forward and back jumps (5, 6), which the match draws by the
    # direction taken, and her fall (7), which a move's last jump still
    # enters by its timeline.
    actions.update(jumpForward=tables["jumps"][1], jumpBack=tables["jumps"][2])
    clips = pose_clips(p, c, {**actions, "fall": tables["fall"]}, image_ids)
    # Her moves play from their timelines, as Zoma's do: the actions of her
    # command entries, each with its level (header r[2]).
    entries = tables["commands"]["entries"]
    moves = sorted({e[k] for e in entries for k in ("air", "near", "far", "crouch") if e[k]})
    levels = {i: p.records[p.action(i).start][2] for i in moves}
    # The reactions whose op 0x01 commands, op 0x20 rolls and branches the
    # match plays (the shock 88, FLY NO HIT 97, the rush air hit 122, the beam
    # hits 83 and 84, hits 75–77, 79, 80, 91, 92, 96, 99, 100, 105, 121, 126 and 132, the toss 129, GON MISS 137
    # and the air reactions), the lose
    # action (59) whose records open every KO, every response's hit effect and
    # every object the clips spawn; her moves, and the guard reactions whose op
    # 0x24 enters COUNTER HIT (174). Each brings what its events spawn, call
    # and branch into, keyed "action+offset" when a branch enters mid-action.
    # Image 0 (a solid marker block) and 8191 are the source's blank displays.
    queue = [(i, 0) for i in [88, 97, 122, 83, 84, 74, 75, 76, 77, 79, 80, 91, 92, 96, 99, 100, 105, 121, 126, 108, 109, 132, 129, 153, 158,
                              167, 172, 59, 60, 62, 133, 120, 107, 114, 137,
                              *filter(None, tables["response_effects"]), *moves,
                              149, 151, 154, 156, 159, 161, 163, 165, 168, 170,
                              *sorted({tables["responses"][i] for i in OWN_TIMELINES}),
                              # 開始時, which a VS round plays from the start.
                              tables["start"], *tables["jumps"], *tables["walks"], tables["fall"]]]
    # What her own timeline plays besides her moves, from which SHUWA's shown images follow (export_authored).
    roots = [i for i, _ in queue if i not in moves and i not in tables["response_effects"]]
    # The object her HUD face spawns (70 + 26, PC 708), which the match makes in the Vs. modes.
    queue.append(tuple(tables["faceHelper"]))
    queue.append((tables["charge"], 0))
    scripts = flatten_queue(p, c, queue + spawned(clips), set(actions.values()), image_ids,
                            {r for r, _ in ZOMA_TWINS.values()})
    # Ryuko's sounds the exported cues play, as stored: RIFF/WAVE, 8-bit mono.
    sounds = export_sounds(c, "ryuko", cued(clips, scripts))
    select = select_program(p, tables["selectFace"], image_ids)
    images = export_images(c, "ryuko", image_ids)
    idle = p.action(1)
    ryuko = dict(source_sha256=digest, images=images, sounds=sounds, clips=clips,
        **tables, scripts=scripts, select=select, palettes=export_palettes(c, image_ids), neutral={i: name for name, i in neutral.items()}, levels=levels, idle=dict(start=idle.start, end=idle.end, records=[list(r) for r in p.records[:idle.end]]))
    write_json(GENERATED / "assets.json", ryuko)
    counts = {key: export_fighter(p, tables["responses"], key, **fighter) for key, fighter in FIGHTERS.items()}
    counts["shuwa"] = export_authored(ryuko, roots)
    demo_name = export_ui()
    export_text()
    for key, (name, sha256) in DEMOS.items():
        export_demo(key, name, sha256, GENERATED / f"{key}.json")
    (GENERATED / "demos").mkdir(exist_ok=True)
    for index, sha256 in STORY_DEMOS.items():
        export_demo(f"demo{index}", demo_name(index), sha256, GENERATED / f"demos/{index}.json")
    write_json(GENERATED / "stages.json", {key: export_stage(key, *stage) for key, stage in STAGES.items()})
    # Python is an independent oracle. Keep fixtures out of the browser bundle.
    cases = []
    for speed, seeds in [(10, range(12)), (0, [0, 1, 42]), (7, [0, 1, 42]), (20, [0, 1, 42])]:
        for seed in seeds:
            cases.append(dict(seed=seed, speed=speed, result=StandingVM(p, seed=seed, speed=speed).run()))
    write_json(FIXTURES / "idle-oracle.json", cases)
    timeline = json.loads((RESEARCH / "ryuko-idle/timeline.json").read_text(encoding="utf8"))
    write_json(FIXTURES / "handoff-timeline.json", timeline)
    export_packs()
    print(f"Exported {len(images)} Ryuko, {counts['zoma']} Zoma, {counts['kiki']} Kiki, {counts['chung']} Chung, {counts['amiro']} Amiro, {counts['anmc']} ANMC P, {counts['giant']} Giant, {counts['suneo']} G Suneo, {counts['yo']} Yo, {counts['sin']} SIN, {counts['lizard']} LIZARD, {counts['kay']} KAY, {counts['dido']} DIDO, {counts['sakuya']} SAKUYA, {counts['alex']} ALEX, {counts['sou']} SOU, {counts['hiso']} HISO, {counts['erus']} ERUS, {counts['feng']} OS FENG, {counts['sean']} SEAN, {counts['gon']} GON, {counts['kate']} KATE, {counts['remu']} REMU, {counts['rear']} REAR, {counts['gigi']} GIGI, {counts['sww']} SWW, {counts['ogi']} OGI, {counts['ziro']} ZIRO, {counts['masa']} MASA, {counts['times']} 3-TIMES, {counts['zenka']} ZENKA, {counts['zmega']} Z-MEGA, {counts['alpha']} ALPHA, {counts['shinz']} SHIN-Z, {counts['zaku']} ZAKU, {counts['pachelo']} PAC-HELO, {counts['golf']} GOLF, {counts['asura']} ASURA, {counts['ttro']} TTRO, {counts['astroman']} ASTROMAN, {counts['yinan']} YINAN, {counts['aya']} AYA, {counts['dora']} DoraEmon, {counts['rario']} RARIO, {counts['training']} TRAINING and {counts['shuwa']} SHUWA images, "
          f"{len(STAGES)} stages, "
          f"idle programs, and {len(cases)} oracle traces.")


# Each stage: its file and hash. After loading a stage, 0x40677c plays the first word of its
# 0x409-byte block, a silent sound in all of these ('235no wav', 'no sound' or 'No'); its
# scripts play its music (export_stage).
STAGES = {
    "court": ("Sport Court", "0-SPORT COURT", "dac3aca92f717921fca4cc1c777a5fe91657b1295b4d56eae1acfcd4c7570988"),
    "train": ("Train Morning", "1-TRAIN MORNING", "d183b2f684062c63586c241cd867aad7a96dc6b7df4a15a17555314b276468f3"),
    "sakuranight": ("Sakura Night", "2-SAKURA NIGHT", "411358a796f19eb3719fc2043ca971ecbcca18b0787b00c3729972724b6132cc"),
    "trainnight": ("Train Night", "3-TRAIN NIGHT", "59af004e91dfa6413b79b7210e937f8a37a338440c35b1bea7bb9f9fc2989311"),
    "dojin": ("Dojin BKG", "4-DOJIN BKG", "265a5a7a2af246bce2b3c4d855e5aff12b9361de15b937cd5868be97eb53866e"),
    "japan": ("Japan Street", "5-JAPAN STREET", "08174c41c6c743485f5cb221ac374cb3d095d0935faba2564758e6ca5654aa21"),
    "park": ("Park Morning", "6-PARK MORNING", "bc93dd038159ab36eac1490d18dee1a5c2cedd81ea0bfe06e800bb9f896e7148"),
    "parknight": ("Park Night", "7-PARK NIGHT", "949ddb6f871ab35421628ca6a7a20d026c351a14af2c08d9718c59bd18447a3b"),
    "sakura": ("Sakura Street", "8-SAKURA STREET", "5cc441325518e4c456d1617fbbdc5b8cbf077ee2070b44c9869e5ed4235c61aa"),
    "greek": ("Greek", "9-GREEK", "14bc51c38cf6d9931b9578c80ea6f072a33cb2b7adab47403c29dae1b5fedc18"),
    "space": ("Space", "10-SPACE", "45523d1e3e1e19c929af26dd04b199b1b574781acc6c19ef1f6edea47dc1a095"),
    "boss": ("Boss Base", "11-BOSS BASE", "837cda375858da2db614f0402d088984a5a13c47b17ae17b4bd5acc35273a54a"),
    "office": ("ZM Office", "12-ZM OFFICE", "da3102370d33a92f0afd24f92bf30645f3c1ba9dba3f2931ee730209b91ae50b"),
    "office2": ("ZM Office T2", "13-ZM OFFICE T2", "a2e6150db7f6545c6f3a8c9626d0e221381680ad639d8acf4ecb3885a66b4054"),
    "brboss": ("BR Boss Base", "14-BR BOSS BASE", "7026e76455e6efa96076f08907be988a3299e80a836435f39ee707e667ee670b"),
    "gi": ("GI Stage", "15-GI STAGE", "2695d56c7d9c91a1496049e9a783fa0a7e0e9e37fbcd42abbf8cd411d63f9b4f"),
    "spacenight": ("Space Night", "16-SPACE NIGHT", "ce2fb3eec353168a698f7f7c159e8130a9734ee84d4014440cb38f1079ecdc86"),
    "streetnight": ("Street Night", "17-STREET NIGHT", "e2227cda8dfa921a3a1eec07e7976dc825af62eb84d8239c9f0ca472f8e1891d"),
}


def export_stage(key, name, filename, sha256):
    """A stage's objects, their timelines and images, and the sounds they cue.

    Round setup (0x408c3f) calls 0x406610, which makes an object (type 4, at
    0, 0) of every named action between the first and the last that holds a
    display, at z 0xc, or 0x64 from the first action of kind 3 (+0x23) on. Its
    first step keeps the start record (0x41221d), whose r[1] bits 3 and 4 scroll
    the object by the camera times r[2:4] and r[4:6] percent (0x40da94–0x40db80).
    The objects it spawns are stage objects too (0x412c40), scrolled by theirs.
    """
    data = (RESEARCH / f"extracted/{filename}.STAGE").read_bytes()
    if hashlib.sha256(data).hexdigest() != sha256:
        sys.exit(f"{name} source hash differs from the verified handoff; refusing to export.")
    c = Container(data)
    p = Program(c)
    objects, z = [], 0xc
    for a in p.actions[1:-1]:
        raw = c.data[c.table39_offset + 39 * a.index:][:39]
        if not raw[0]:
            continue
        if struct.unpack_from("<I", raw, 35)[0] == 3:
            z = 0x64
        if any(r[0] == 0x0c for r in p.records[a.start:a.end]):
            objects.append(dict(action=a.index, z=z))
    scripts = flatten_queue(p, c, [(o["action"], 0) for o in objects], set(), set())
    named = lambda action, offset: f"{action}+{offset}" if offset else str(action)
    reached, todo = set(), [named(o["action"], 0) for o in objects]
    while todo:
        if (k := todo.pop()) not in reached:
            reached.add(k)
            todo += [named(e["action"], e["offset"]) for e in scripts[k]["events"] if e.get("action")]
    scripts = {k: v for k, v in scripts.items() if k in reached}
    events = [e for script in scripts.values() for e in script["events"]]
    if any(e["op"] not in ("color", "motion", "spawn", "random", "test", "global", "sound") for e in events):
        sys.exit(f"{name} runs records the match does not; refusing to export.")
    # Music: in round 1 each stage's base action stops every sound with its empty sound 0 (type 0,
    # 0x4034e0), and 5 ticks on, unless global 11 is 10, loops its track (type 0x11, 0x403476; Sport
    # Court's 遠景, PCs 15–23). Its 'off' action stops every sound while global 14 is 200 and loops the
    # track again once it leaves (PCs 3–13). Greek's and Sakura Night's open with a jingle (type 1).
    cued = sorted({e["index"] for e in events if e["op"] == "sound"})
    types = {index: u16(data, c.sounds[index]["header_offset"] + 40) for index in cued}
    if any(t not in (0, 1, 0x11) or (t == 0) != (not c.sounds[i]["size"]) for i, t in types.items()):
        sys.exit(f"{name} cues a sound that neither stops every sound nor plays a WAV; refusing to export.")
    sounds = export_sounds(c, key, [index for index in cued if types[index]])
    for sound in sounds:
        sound["loop"] = bool(types[sound["index"]] & 0x10)
    spawned = {(e["action"], e["offset"]) for e in events if e["op"] == "spawn" and e["action"]}
    # A stage object restarts after a display (0x4127b7), and is deleted without one.
    if any(offset or not any(r[0] == 0x0c for r in p.records[p.action(action).start:p.action(action).end])
           for action, offset in spawned):
        sys.exit(f"{name} spawns an object past its start record or without a display; refusing to export.")
    scroll = {}
    for action in {o["action"] for o in objects} | {action for action, _ in spawned}:
        header = p.records[p.action(action).start]
        # Bits 1 and 2 tile the image across the screen (0x40db84); no stage uses them.
        if header[1] & 6 or s16(header, 2) < 0 or s16(header, 4) < 0:
            sys.exit(f"{name} action {action} tiles or scrolls backward; refusing to export.")
        scroll[action] = [s16(header, 2) if header[1] & 8 else 0, s16(header, 4) if header[1] & 0x10 else 0]
    # Image 0 is the background here, not a marker.
    images = export_images(c, f"stages/{key}", {f["image"] for s in scripts.values() for f in s["frames"]})
    return dict(name=name, source_sha256=sha256, objects=objects, scroll=scroll, scripts=scripts, images=images,
                sounds=sounds)


def export_sounds(c, prefix, indices):
    """Write sounds `indices` of container `c`, dropping stale ones; return their files."""
    folder = PUBLIC / "sounds"
    folder.mkdir(exist_ok=True)
    sounds = []
    for index in sorted(indices):
        entry = c.sounds[index]
        wav = c.data[entry["data_offset"]:entry["data_offset"] + entry["size"]]
        if wav[:4] != b"RIFF" or wav[8:12] != b"WAVE":
            sys.exit(f"{prefix} sound {index} is not RIFF/WAVE; refusing to export.")
        filename = f"sounds/{prefix}-{index}.wav"
        write_if_changed(PUBLIC / filename, wav)
        sounds.append(dict(index=index, filename=filename))
    for path in folder.glob(f"{prefix}-*.wav"):
        if path.name not in {Path(s["filename"]).name for s in sounds}:
            path.unlink()
    return sounds


def kgt_timeline(p, action, offset=0):
    """A KGT lettering's displays from `offset`, following op 0x0a jumps until op 0x05 or its end: each
    with the op 0x23 blit mode (and mode 4's fade, r[5]) and colour offsets (r[2:5]) in force and the op 0x03
    sounds just before it, and the
    header's r[1:3], the wait the round manager counts for it (0x4068e0). A jump
    back to a record already run ends it, with `loop` the frame it repeats from."""
    current, pc = action, p.action(action).start + offset
    frames, sounds, mode, fade, tint, seen, loop = [], [], 0, 0, [0, 0, 0], {}, None
    for _ in range(1000):
        if pc >= p.action(current).end or p.records[pc][0] == 0x05:
            break
        seen.setdefault(pc, len(frames))
        record = p.records[pc]
        if record[0] == 0x0a and u16(record, 1):
            current = u16(record, 1)
            pc = p.action(current).start + record[3]
            if pc in seen:
                loop = seen[pc]
                break
            continue
        if record[0] == 0x03:
            sounds.append(u16(record, 2))
        elif record[0] == 0x23:
            mode, fade = record[1], record[5] if record[1] == 4 else 0
            tint = [s8(record, 2), s8(record, 3), s8(record, 4)]
        elif record[0] == 0x0c:
            f = display_record(p, pc)
            frame = dict(pc=pc, image=f["image"], duration=f["duration"], dx=f["dx"], dy=f["dy"], mode=mode,
                         **({"fade": fade} if fade else {}), **({"tint": tint} if any(tint) else {}))
            frames.append(dict(frame, sounds=sounds) if sounds else frame)
            sounds = []
        pc += 1
    timeline = dict(wait=u16(p.records[p.action(action).start], 1), frames=frames)
    return timeline if loop is None else dict(timeline, loop=loop)


def export_text():
    """The EXE's bitmap RC_BMP_text (0x409a98), whose 10x16 digits 16 apart on its top row count a
    story's life bars (0x40bed0): 8-bit, bottom-up, black drawing nothing (0x40b5ad)."""
    data = (RESEARCH / "extracted/SCWU.EXE").read_bytes()
    if hashlib.sha256(data).hexdigest() != "9a191b142f219ffe6cdac0ea4f5df34585f57f4dcd4a3478d8c471dfae66d131":
        sys.exit("SCWU.EXE's hash differs from the handoff; refusing to export.")
    # The resource's data, which the hash fixes in .rsrc (RVA 0x2272f8).
    at = 0x1042f8
    size, width, height = struct.unpack_from("<Iii", data, at)
    pixels = data[at + size + 1024:at + size + 1024 + width * height]
    rows = b"".join(pixels[width * (height - 1 - y):width * (height - y)] for y in range(height))
    write_if_changed(PUBLIC / "text.png", indexed_png(width, height, rows, data[at + size:at + size + 1024], True))


def export_ui():
    data = (RESEARCH / "extracted/SCWU.KGT").read_bytes()
    digest = hashlib.sha256(data).hexdigest()
    if digest != "2d49a4702cd3775f063a83dbfda94a950e7d7f1dca201522756960f31080b772":
        sys.exit("SCWU UI source hash differs from the handoff; refusing to export.")
    c = Container(data)
    p = Program(c)
    # The letterings the round manager spawns (0x408c80-0x408e03, 0x409444): the
    # round-start animation's logo wipe (13 spawns 115 on Vs. CPU's path, PC 94),
    # rounds 1-5's 'DRESS 1'-'DRESS 5' (the word at 0x4451c4 + round x 2,
    # 0x408d70: 15-19), 'SHOW TIME' (25) and the KO lettering (26), which YOU
    # WIN, YOU LOSE, DRAW and DOUBLE KO (28, 29, 32, 33) repeat. Between rounds
    # (state 900, 0x4096c0) KGT 14 counts its 50 ticks while its 116 (PC 103)
    # wipes the logo back in and holds it. The result states wait out 1P/2P WIN
    # (30, 31), PERFECT (27) and DRAW/DOUBLE KO (32, 33), which show nothing
    # or jump to 26; a story's (0x4091fc, 0x40929f) YOU WIN or YOU LOSE (28,
    # 29), which play 26's displays with waits of their own.
    wait = lambda action: u16(p.records[p.action(action).start], 1)
    life = lambda timeline: sum(frame["duration"] for frame in timeline["frames"])
    ko = kgt_timeline(p, 26)
    # KGT 13's own displays up to its op 0x05, which deletes it, on each path (PCs 75, 82, 93): 320
    # ticks, 360 past the VS splash's spawns.
    opening = dict(brief=life(kgt_timeline(p, 13, 7)), later=life(kgt_timeline(p, 13, 7)),
                   first=life(kgt_timeline(p, 13, 14)), logo=life(kgt_timeline(p, 13, 25)))
    calls = dict(start=wait(13), opening=opening, rounds=[kgt_timeline(p, 15 + i) for i in range(5)],
                 fight=kgt_timeline(p, 25), transition=dict(kgt_timeline(p, 116), wait=wait(14)),
                 results=dict(win=wait(30), perfect=wait(27), draw=wait(32)),
                 story=dict(win=kgt_timeline(p, 28), lose=kgt_timeline(p, 29)))
    # KGT 13's VS path (global 3 isn't 0, PC 72): in round 1 (PC 73) it spawns VS L, VS R, V and S
    # (118, 119, 122, 123, PCs 82-85), and from round 2 demo black (117, PC 76), the logo for 110
    # ticks and its wipe; each at its spawn record's place (r[8:12]) and z (r[13]). Their op 0x1f
    # loops wait on global 15 = 10, which 13 clears (PC 69). 13's own displays only repeat them: the
    # halves joined (199) is VS L's and VS R's images where they stand, for 50 of their 150 still
    # ticks, and the logo (182) is demo black's first, held 10 of its 50. At global 10 = 10, as a
    # story's select screen leaves it, 13 takes demo black in every round (PC 71), which skips its
    # first 70 ticks (117 + 7, PC 824): `brief`.
    def spawned(pc, offset=0):
        record = p.records[pc]
        timeline = kgt_timeline(p, u16(record, 2), offset)
        return dict(timeline, z=record[13], frames=[dict(f, dx=f["dx"] + s16(record, 8), dy=f["dy"] + s16(record, 10))
                                                   for f in timeline["frames"]])
    # TEAM VS's demo leaves global 3 at 100, which the 2P cursor keeps (KGT PCs 540, 547, 584): 13
    # takes the VS splash every round (PC 74), and between rounds 14 (PC 102) slides VS L and VS R
    # in from the screen's edges (120, 121, PCs 110-111) to join where they stand; 14's own displays
    # only repeat them.
    calls["logo"] = spawned(94)
    calls["vs"] = dict(first=[spawned(pc) for pc in range(82, 86)], later=[spawned(76)], brief=[spawned(76, 7)],
                       team=[spawned(pc) for pc in (110, 111)])
    timelines = [ko, calls["logo"], *calls["rounds"], calls["fight"], calls["transition"],
                 *(t for path in calls["vs"].values() for t in path), *calls["story"].values()]
    # The select screen (object type 10, 0x406fc0) reads the system block the
    # loader copies from the file's tail to 0x435474: the players' names, 256
    # bytes each, the action words from 0x4451c2 (13, 14, 15, ... the round
    # letterings'), its cursors' (0x445250: 1P, 2P and their decided forms),
    # the grid's origin, spacing, columns and rows (0x4452b0–0x4452ba), where
    # each side's hovered player stands (0x4452bc, 0x4452c4) and how far apart
    # TEAM VS stands the members it picked (0x4452c0, 0x4452c8: a member with n
    # left to pick n times that from it), and a flag byte a player (0x4452cc +
    # index: bit 0 story, bit 1 VS).
    tail, base = data[c.common_end:], 0x435474
    at = lambda address, fmt: struct.unpack_from(fmt, tail, address - base)
    if at(0x4451c2, "<3H") != (13, 14, 15):
        sys.exit("The KGT system block no longer maps to 0x435474; refusing to export.")
    cursors = at(0x445250, "<4H")
    # After the names, 200 response definitions of 36 bytes (0x438674): a
    # name, then a flag byte whose bit 0 marks a hit (ヒット, Chuck), which a
    # guard can't take (0x40f544) and a CPU's guard trades for the other
    # height's (0x40f4dc, 0x40f50d).
    hits = [i for i in range(200) if tail[0x438694 - base + 36 * i] & 1]
    # A damaging hit past the victim's first spawns its hit count (object type 7, 0x40f837), whose
    # first step spawns ヒット文字"HIT" (the word at 0x4451aa) and each digit's ヒット数字
    # (0x4451ac + digit x 2), ones first, leftward by KGT action 1's first record's r[2]; its r[1]
    # bit 0 would shift them right by that per digit (0x40ab3b-0x40abc5). They run as KGT objects
    # (+0x15a 2, 0x406890), and their actions' flag bit 0x20 deletes them as they run out (0x41279b).
    label, = at(0x4451aa, "<H")
    digits = at(0x4451ac, "<10H")
    header = p.records[p.action(1).start]
    counted = flatten_queue(p, c, [(a, 0) for a in (label, *digits)], set(), set())
    if (header[1] & 1 or any(not c.data[c.table39_offset + 39 * a + 35] & 0x20 for a in (label, *digits))
            or any(e["op"] not in ("color", "motion") for s in counted.values() for e in s["events"])):
        sys.exit("The hit count shifts its digits, loops or runs records the match does not; refusing to export.")
    combo = dict(label=label, digits=digits, width=header[2], scripts=counted)
    x0, y0, dx, dy, cols, rows, x1, y1, mx1, my1, x2, y2, mx2, my2 = at(0x4452b0, "<14h")
    select_images = set()
    select = dict(cursors=cursors, origin=[x0, y0], step=[dx, dy], cols=cols, rows=rows, sides=[[x1, y1], [x2, y2]],
                  members=[[mx1, my1], [mx2, my2]],
                  flags=list(tail[0x4452cc - base:0x4452cc - base + 50]), named=[bool(tail[256 * i]) for i in range(50)],
                  programs={})
    for cursor in cursors:
        select["programs"].update(select_program(p, cursor, select_images)["actions"])
    # The title (0x4080a0) plays T1 (the demo at 0x4438a1), then T2 (0x44389c),
    # and lists the modes 0x4438a4's bits 4, 8 and 0x10 allow (0x408263): story
    # (0), VS single (1) and VS multi (2). Its cursor (0x445244) stands where
    # each mode's action's first record says (0x445246, 0x445248, 0x445258).
    demo_name = lambda index: tail[0x43d49c - base + 0x100 * (index - 1):].split(b"\0")[0].decode("cp932")
    if (demo_name(tail[0x4438a1 - base]), demo_name(tail[0x44389c - base])) != ("T1", "T2"):
        sys.exit("The title no longer plays T1 and T2; refusing to export.")
    cursor, story, single = at(0x445244, "<3H")
    multi, = at(0x445258, "<H")
    flags = tail[0x4438a4 - base]
    title = dict(cursor=cursor, flags=flags,
                 items=[[s16(p.records[p.action(a).start], 1), s16(p.records[p.action(a).start], 3)]
                        for a in (story, single, multi)])
    select["programs"].update(select_program(p, cursor, select_images)["actions"])
    # The continue screen (0x4084f0) plays CONTINUE (the demo at 0x4438a0) with
    # its cursor (0x44524a), which stands where YES's and NO's actions' first
    # records say (0x44524c, 0x44524e).
    # TEAM VS's select screen plays TEAM VS (the demo at 0x44389f) in CHAR SELECT's place.
    if demo_name(tail[0x44389f - base]) != "TEAM VS":
        sys.exit("TEAM VS's select screen no longer plays TEAM VS; refusing to export.")
    if demo_name(tail[0x4438a0 - base]) != "CONTINUE":
        sys.exit("The continue screen no longer plays CONTINUE; refusing to export.")
    cursor, yes, no = at(0x44524a, "<3H")
    resume = dict(cursor=cursor, items=[[s16(p.records[p.action(a).start], 1), s16(p.records[p.action(a).start], 3)]
                                        for a in (yes, no)])
    select["programs"].update(select_program(p, cursor, select_images)["actions"])
    cues = {u16(r, 2) for records in select["programs"].values() for r in map(bytes, records) if r[0] == 0x03}
    sounds = export_sounds(c, "kgt", {i for t in timelines for f in t["frames"] for i in f.get("sounds", [])} | cues)
    # 17–23: stock digits EMPTY/100–600 (KGT 45–51, 0x445202); 31–38: gauge
    # shimmer; 135: UNDER PW.
    ids = {17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 39, 40, 41, 135, 146}
    ids.update(range(31, 39))
    ids.update(range(47, 93, 5))
    ids.update(f["image"] for t in timelines for f in t["frames"] if c.images[f["image"]].width > 1)
    ids.update(i for i in select_images if c.images[i].width and c.images[i].height)
    ids.update(f["image"] for s in counted.values() for f in s["frames"])
    (PUBLIC / "ui").mkdir(exist_ok=True)
    images = []
    for index in sorted(ids):
        record = c.images[index]
        pixels, palette, _ = c.pixels_and_palette(index)
        filename = f"ui/{index}.png"
        write_if_changed(PUBLIC / filename, indexed_png(record.width, record.height, pixels, palette, True))
        images.append(dict(index=index, width=record.width, height=record.height, filename=filename))
    # The word ends at 600: stocks 7–10 show HPA-971's authored digits, copied
    # verbatim for the DOM (Menu.svelte names en/7.png … en/10.png) and packed
    # below as the HUD's en-7 … en-10 textures.
    (PUBLIC / "en").mkdir(exist_ok=True)
    for stocks, art in zip(range(7, 11), AUTHORED_ART[:4]):
        write_if_changed(PUBLIC / f"en/{stocks}.png", (ROOT / art).read_bytes())
    write_json(GENERATED / "ui.json", dict(source_sha256=digest, images=images, sounds=sounds, ko=ko, calls=calls,
                                           select=select, title=title, hits=hits, combo=combo, **{"continue": resume}))
    return demo_name


DEMOS = {
    "select": ("CHAR SELECT", "b4b3435391a728f77316270909efad69c06c1d8b0c535c2cca63e91ebed2deef"),
    "t1": ("T1", "76c9b0b306f2bd30edfa370df96b667a8ad5dac8fd736f3e114a3978b390ac87"),
    "t2": ("T2", "2ec2d19c80d28957b8e9207b1668791e6c1cb443fdb8e883aee2cd12c828260a"),
}


# The demos story steps play (type 2, 0x406ad4) by their index in the KGT's demo names
# (0x43d49c), CONTINUE (9, the byte at 0x4438a0), which the continue screen plays, and TEAM
# VS (11, 0x44389f), TEAM VS's select screen's.
STORY_DEMOS = {
    3: "9febfbfae82e64de5918df27896a32d18ef33dc6158d39138698ef63a6b4a567",  # --NEXT--
    4: "62e367836d415a913d2aab788b5ee7c22b80b8b05e0e7c23617f4821425b1061",  # --BR ANOTHER NEXT--
    5: "245e5db2bbd4dc39c42fd3f29edadd9bbbd34181024815283b2b987289d09a27",  # --SEED NEXT--
    6: "b1aab7f7fbef6643fa92a46a843143f57a35145cbcbbd689d8f1834d1db62c3c",  # --BR ZERO NEXT--
    7: "86b6bb7938c532ab3dafb6aeccc0f398c1568126a04660bda153753f10e35053",  # --BR BOSS NEXT--
    8: "653dbd52632fafcde516c624ce0e8e446bff801acb47b48328008b3464109332",  # --ZA NEXT--
    9: "427dce1b24ae765b4dda0de174cbb79eff3a82f08cea243a8015912dac602865",  # CONTINUE
    11: "b76ccc2593a088164ae2931f4c70b6c7485159e43c9931f82c235eb5a7d71eda",  # TEAM VS
    12: "1c2eda4d2ffb1dfc6105f0e6bfe965a7176f8b58c4b6c640dac47a319b9faca7",  # --ZenkaOP
    13: "681c491e9b2c3bb5dbf24435bc48a2fd0a941860c6c4577dceeca7245adfbe15",  # --ZenkaLOST
    14: "72d4476ccf0b5eb87f37d55e700e22d611357fe8c3cc055d3454f2ddab4aa630",  # --Z-MEGA OP
    15: "d05b1f5167ce1bece2cbbc55ff0ab86400a2e0120c68ae0b012c95feaf1693cc",  # --Z-MEGA WIN(ED3)
    16: "a9045ae837492d5bb8fe942bebfbd72c24802a69eeecfd18dc708845132a8633",  # --ALPHA OP
    17: "9995b177af2d509550e038a7982f26a5579739016b90ff2ff93aa6a61a487bcd",  # --ALPHA LOST
    18: "c8780ab48f46cd69e6267da98b2b38f75ad93dba611102681c403bcfe7b6226e",  # +BR-OP
    19: "86da7f06f515f8be8b554f5fe41a1e2f0219339d9dd7b7e356a08757e18300d4",  # +BR-RARIO
    20: "756f60f4a7f4c2f38ddcb36cd29ea633f024fff52c7fec12030a703049a8e4a2",  # +BR-RZ1
    21: "88a019e13f0368a506a9a5ba8916d05cb0edb4fd299d03974b2045d27fa05e76",  # +BR-RZ OP
    22: "1f693d5f0e16e17d68f0886dca48f6a66768d54383233e6df6ce871b27298dbb",  # +BR-END
    23: "3956f6c4531352928f97b4dcbd9461084257a7e4ec4668f279b1eb84d8acc466",  # Challenge
    24: "5e9679cc7df1ed93dcfff486db0039d63d7fe6b8f2e2c8e20775fa93c6eeb67a",  # --Challenge BR--
    25: "e72e45322cd7b52bdea9b79ed14d7877a7ad04af6af4b1064e652eec844eb0ae",  # --ENDING--
    26: "61a36d24261cba8175eeb9eea13ea5fac24a1b261cc3f8fa19affd84c5d6f23a",  # --NEXT Zaku Halo--
    27: "c95b49f7b98e00604973dafd4862d047f6915eecd996613eff9f186e718ab944",  # --NEXT MASA 3T--
    28: "64df98d8236505348a47d61721ed4874216633bee89ca508ed44abf219461e28",  # =PASS=
    29: "e723b4494d15526a65399806179717b56f33e9ebfd3869eae2be1e79faf2187a",  # END A
    30: "5386786badd3c8a713207e2aaa601abf418057febc9524f53751d66851b990a4",  # RYUendA
    31: "9c7ced5d29367eeb73b2715d0e7ae073f9f58e16340c627e63c2cc31e1456312",  # RYUendB
    32: "3b4a674d235bc919804d60569207c1b6e1888350f7b82acbba3e7aced873e227",  # ZOMAendA
    33: "7cd21668faa96bcff318830bf09b388e7fef360aa813355786700464ce501bf6",  # ZOMAendB
    34: "b6b84216ec9b7eec0967d0d01ab88e5c5bc730f5b72ba37a4273db8e596f2bbb",  # AMIendA
    35: "0076c767dd890abb65bcd2c081ff2bd3d28e1548150967a456d6d1a63c81e6b7",  # AMIendB
    36: "fd1cc1cf48d1c88820a39a4e50b93318d21475bbf863df791e7faed0a9c7a540",  # ANMCendA
    37: "cf7f97cd292292984754b77d9fafed9c3c8e52e7de643841690219424d6ea4f7",  # ANMCendB
    38: "66cff746590c117f82a7dae8d15466949c22f384ff7ed22c365987fae18e02d6",  # KIKIendA
    39: "7eff714454572e675fffe49e2882b7e09e2424c5ce4031897041f3519d34946e",  # KIKIendB
    40: "4c50ccd899e1233e282da2dabce9b8ac2d1c72921d8aca8cdd93dbbab8ed44b4",  # CHUendA
    41: "31253734e1b236a76bc08f0f682310e7d52b42b3ab3a647dd5f07b4fde73f231",  # CHUendB
    42: "31b7f7d228432bf49c1849d22b45166131878a6d2ef0732a397b675a33a593a1",  # GIANendA
    43: "b0551f778c771b2d27ada571e393f08da03f842749d23b2f92b77da7627506b4",  # GIANendB
    44: "337c0025578099a5d0f25f0ff2817b870c03caa140743a7c10d29807c10f327a",  # SUNEendA
    45: "3c848f5311d956e656017ede824df3e219f2371928722fe4faf641a7ddb359b3",  # SUNEendB
    46: "1a57d5015e3817d6d2ef508e5bbf4157ebe1e37d7d3bb7af25ee9159c4c12b3a",  # YOendA
    47: "9168e85164b79f750690335775a6f30f4c38362a15e42fff552b3a461d074c12",  # YOendB
    48: "056181c37c1bced5d039f9d4c7ce36c68af01605d99c859eeacc6818db4dc72b",  # SINendA
    49: "822a86ed54893e7d69335c424fdb1add804faefce3d95dbd8de00bd2da602c1f",  # SINendB
    50: "cfc5839deb36975392f4acd840bf048fdb48bd55d9cf238ab2fb3aa2b13a8912",  # LIZendA
    51: "3eedce2504ce1efa3893c43891d159e2cd8ccd8a97c2d984966cadaf7aaf4f70",  # LIZendB
    52: "a40e8e3a096ad2ed3912111d9a005bd372026072f65707c620a9637aed978614",  # KAYendA
    53: "e9f620b6596a1b7a4f08a9e2b3f3275fd78b56e921b1568d6e2e181b16de10a4",  # KAYendB
    54: "d76256a62734b2cb8a9e74093de9e2536c2b49e989a068386bdea6370130b105",  # DIDOendA
    55: "051a84e377a0de284783ed8234475a1a505167860ae1635e016e37e5fb5bfe81",  # DIDOendB
    56: "8fb8db7a31b4cf341262cc2aaa06875002e4f676994d26e1c0581144b1d98e51",  # SAKUendA
    57: "8e4f7038e3185bbb5e6c1d9f22c96c785002403c9b327ed15ae982c6af46b8a4",  # SAKUendB
    58: "ae716030b8b42a5d11b9b83a391c606437a6ee6fabaddad4308cca0890099c10",  # ALEXendA
    59: "87680cb70e1c3b22cca6678a16136227cd67edd6b0fc87efa1cbe640d621d6bf",  # ALEXendB
    60: "ccb0ab355bf16933faf81a110fa8aba88facdf0df7b7d3f249beaf9849cee950",  # SOUendA
    61: "38f9090c1426d56d2d741cbec3b5ccff1d58fc80695487f2508725206eb9c520",  # SOUendB
    62: "992ea88f170e7f1460ec372cd6552480bec36c1797cbe59efe00aa6156618c0e",  # HISOendA
    63: "8dde86f8e7d9ad4d6bf39af7d62a39922f67962913a42da6439f226fa285485e",  # HISOendB
    64: "3d3ad5257e7481b388daa67abb9fed878a311e0f661c87f57b12b3332d3183e7",  # ERUSendA
    65: "abafe78c452c2007b64e4a75a90526eac3861155a932ba7176b6cf92465f94cc",  # ERUSendB
    66: "e7852f69b099f6fec94a36bcaab450bf861947b022e62efccced279b5e481fe7",  # OSFendA
    67: "17eee1394b713c5ea9d6d467582f9c1f12abcc2703b06785a8f278de2427ba70",  # OSFendB
    68: "71b7edb3ec347acf3ff8860d1949e21963a48bc8455d449e8d023cf0fa688ffe",  # SEANendA
    69: "900e6d180bd721c2fdd5e28904bb78d972fec783b858b3855afbc3802109f5e3",  # SEANendB
    70: "29a21622753d13656115643c3da5d78dd6cdafb15eed8d493179817875231a9a",  # GONendA
    71: "19681552e139a9e14fe1b2c1a91307d55b6eb429210585d65b8786cff337f76e",  # GONendB
    72: "211b94cbcee858de94d1113890c21c284c4027492841556596490c6c9478daeb",  # KATEendA
    73: "8bdc50285b8f5d5e12ed252abba1fbefe108a1f2d7e5ce6704a34bce5572c585",  # KATEendB
    74: "ff8d22c7cafe8b70682b5d977361c9df8b7828bd08b8dc7d689ce181215772f9",  # REMUendA
    75: "85302f9d7f595374718f17cd608ed056196182a9c3039386e73199fcefbbe54c",  # REMUendB
    76: "2513434469236a834995f923bbc07473e40151821338684a820dc4316248558e",  # REARendA
    77: "f1560c378d6184816b6b3f88c7b4ba6f4f86b445d1dda7bc0b6d4e3897b589a2",  # REARendB
    78: "3a1226663714c8f0038ef31a300f474998990e12932706cddd253ce55e0de9cb",  # GIendA
    79: "527383c55229abf08ad8ca51ae29064839030d8719277367d59e98bcb6f88d3e",  # GIendB
    80: "01c7a5e192252f785964f5a362db38c3a5cd7dd2bb244bd673c659d7d2d454e8",  # SWWendA
    81: "fa94b36af3f7cc8b54a0262981fa99d4d313c9825b4d95efcb133c688525421b",  # SWWendB
    82: "ce0a61690a07d4aae817b3deb2b4132c1e5fe8906e531958181e568e883d8b5a",  # OGIendA
    83: "6f344e0890fce789c60da752df6e53454f857db0ce9a1b8e0133051dfe9e06b0",  # OGIendB
    84: "de9aca0bc08e519f0a6703d9acc9eb0ef6906b302a59df47df7ba98e3fbffa66",  # ZIROendA
    85: "ef9755dd0504b075dc586b3fe4ad468625478b50af2a65d5b75889132a20280e",  # ZIROendB
    86: "f82e0bd6bd315666586fe42eeeccfb2a0c0eaa6bd922fdd12765310936d8e0f5",  # YINANendA
    87: "3eabb87be0d06e4dcb1e4d204a69ac54a4e9e47eba12b83c5bdad957043f4277",  # YINANendB
    88: "af435c8d985618d1b3a0e6b11499c79a8e373d3ece5b89d0509255c1df9b7f0f",  # Zenka End
    89: "dc83a444e2a2307e845558fef1151c59723445adb47f9d28e7b74bbac511dde1",  # Zmega End
    90: "8a16fad41ff216ee66042e04f1ae6869c3216d890554d25a2e46f043ab22b2de",  # Alpha End
    91: "dae8dcaca92386eeaf960b0ac62370671ee6bc0ab0fba3392896b5fecfdffb9f",  # DoraOP
    92: "2dc1841f7247acaacb82627cd2b475842c5342923c48122083b72de59a2c1604",  # DoraED
}


def export_demo(key, name, sha256, out):
    """A demo as raw records: the select screen's, CHAR SELECT (demo 10, the byte at
    0x44389e for VS single), the title's, T1 and T2 (demos 1 and 2, the bytes
    at 0x4438a1 and 0x44389c), and the story's. 0x403fc0 loads it and 0x406790 makes an object (type
    4, at 0, 0) of every named action between the first and the last that holds a
    display, at z 0xc, or 0x64 from the first action of kind 3 (+0x23) on, as a
    stage's. After the common container the loader reads 0x409 bytes to 0x427c94
    (0x4040d2), of which 0x406790 keeps the flags (0x427c96, bit 0 lets a press
    skip it) and the ticks it lasts (0x427c99, 0 for until a press)."""
    # The KGT's names differ from the files' in case (Challenge, CHALLENGE.DEMO).
    path, = (path for path in (RESEARCH / "extracted").glob("*.DEMO") if path.stem.upper() == name.upper())
    data = path.read_bytes()
    if hashlib.sha256(data).hexdigest() != sha256:
        sys.exit(f"{name} source hash differs from the verified handoff; refusing to export.")
    c = Container(data)
    p = Program(c)
    objects, z = [], 0xc
    for a in p.actions[1:-1]:
        raw = c.data[c.table39_offset + 39 * a.index:][:39]
        if not raw[0]:
            continue
        if struct.unpack_from("<I", raw, 35)[0] == 3:
            z = 0x64
        if any(r[0] == 0x0c for r in p.records[a.start:a.end]):
            objects.append(dict(action=a.index, z=z))
    actions = {str(a.index): [list(r) for r in p.records[a.start:a.end]] for a in p.actions[1:-1]}
    image_ids = {display_record(p, pc)["image"] for pc in range(len(p.records)) if p.records[pc][0] == 0x0c}
    # Image 0 shows like any other (0x40ccc4 skips only a missing one): CHAR
    # SELECT's P1 sign opens on it, T1's ALICUU screen and T2's backdrop are it.
    # Sound 0, which the demo's header (0x40684c) and CHAR SELECT's closing
    # panels and T2's backdrop cue, is empty in all three.
    cues = {u16(r, 2) for r in p.records if r[0] == 0x03 and c.sounds[u16(r, 2)]["size"]}
    flags, duration = data[c.common_end + 2], struct.unpack_from("<I", data, c.common_end + 5)[0]
    # Each sound's length, by which the scene tells a story demo's tracks from its cues.
    sounds = export_sounds(c, key, cues)
    for sound in sounds:
        wav = (PUBLIC / sound["filename"]).read_bytes()
        rate, size = struct.unpack_from("<I", wav, 28)[0], struct.unpack_from("<I", wav, wav.index(b"data", 12) + 4)[0]
        sound["seconds"] = round(size / rate, 2)
    images = export_images(c, key, image_ids - {8191})
    if key in DORA_GRIDS:
        _, dora, _ = player(*FIGHTERS["dora"]["source"])
        face = image_rgba(dora, 266)
        ui = json.loads((SHUWA / "spec.json").read_text(encoding="utf8"))["ui"]
        tile = png_rgba((SHUWA / ui["tile"]).read_bytes())
        for index in DORA_GRIDS[key]:
            record = c.images[index]
            grid = image_rgba(c, index)
            paint_dora_cell(grid, record.width, face)
            if key == "select":
                paint_shuwa_cell(grid, record.width, tile)
            write_if_changed(PUBLIC / f"{key}/{index}.png", rgba_png(record.width, record.height, bytes(grid)))
    write_json(out, dict(source_sha256=sha256, objects=objects, actions=actions, images=images,
                                               sounds=sounds, flags=flags, duration=duration))


# The committed art the export reads: HPA-971's authored EN stock digits for
# 700–1000, then Dora's nameplate, then every file of SHUWA's (art/shuwa/game,
# dotfiles aside) sorted by path, then the mode-select signs' lettering
# (art/signs) the same way. One order, hashed by inputs() and exporter()
# and concatenated in the same order by scripts/fingerprint.sh (used by
# scripts/fetch-generated.sh and upload_r2.sh) and testing.ts's exporterSha.
AUTHORED_ART = ("art/hud/en-700.png", "art/hud/en-800.png", "art/hud/en-900.png",
                "art/hud/en-1000.png", "art/dora/name.png")


def art_tree(folder):
    """Every file under `folder`, dotfiles and symlinks aside, sorted by path —
    the recursive enumeration scripts/fingerprint.sh's finds and testing.ts's
    artFiles share. The order is the filesystem bytes' own (the shells'
    LC_ALL=C): for valid UTF-8 names code-point order already is byte order,
    but keying on os.fsencode keeps the bytes explicit — and right for the
    surrogateescape names a non-UTF-8 filesystem can carry."""
    return sorted((path.relative_to(ROOT).as_posix() for path in (ROOT / folder).rglob("*")
                   if not path.is_symlink() and path.is_file() and not path.name.startswith(".")),
                  key=os.fsencode)


def authored_art():
    return [*AUTHORED_ART, *art_tree("art/shuwa/game"), *art_tree("art/signs")]


def dom_art():
    """The art the DOM names by path under ASSET_BASE, sorted and unique: App.svelte's pause icon,
    Menu.svelte's cheat digits and stage thumbnails, the Instructions sources' select and gauge art,
    moves.ts's guide art and nameplates, and the shared page.ts backdrop the profile page reuses. The
    literal paths are the one source, so this scans the same text; the regex takes whole nested paths
    (a stage thumbnail is stages/<stage>/<image>.png)."""
    sources = [ROOT / "src/App.svelte", ROOT / "src/Menu.svelte",
               *sorted((ROOT / "src/instructions").glob("*.svelte")),
               ROOT / "src/instructions/moves.ts", ROOT / "src/instructions/page.ts",
               *sorted((ROOT / "src/profile").glob("*.svelte")), *sorted((ROOT / "src/profile").glob("*.ts"))]
    return sorted({name for source in sources for name in re.findall(r"(?:[a-z0-9]+/)+[0-9]+\.png", source.read_text(encoding="utf8"))})


def published_files():
    """The keys under PUBLIC that the bucket serves under the version, sorted: the packs, each stage's music
    cues (playMusic fetches those one by one, not from a pack) and dom_art(). A listed file that is missing fails."""
    stages = json.loads((GENERATED / "stages.json").read_text(encoding="utf8"))
    packs = [f"packs/{path.name}" for path in (PUBLIC / "packs").glob("*.bin")]
    music = [sound["filename"] for stage in stages.values() for sound in stage["sounds"]]
    files = sorted({*packs, *music, *dom_art()})
    missing = [name for name in files if not (PUBLIC / name).is_file()]
    if missing:
        sys.exit(f"Published files missing from public/assets; refusing to export: {', '.join(missing)}")
    return files


def assets_version(files):
    """The first 16 hex digits of one sha256 over each published key, then its bytes."""
    digest = hashlib.sha256()
    for name in files:
        digest.update(name.encode("utf8"))
        digest.update((PUBLIC / name).read_bytes())
    return digest.hexdigest()[:16]


# Mirrors packs.ts's selectAssets (scene.ts's before): the images (op 0x0c) and sounds (op 0x03) that a
# player's select programs (select.ts) show or play, within what the player exports. Boot holds them,
# since the select screen uses them from the start; the rest of a player's files go to its fighter pack.
# ZAKU's and PAC-HELO's Chii sign boards go to the on-demand mode-select pack (excluded from both boot
# and fighter packs), ZAKU's authored 8007 with them as B.R. CHAOS's board (HPA-770) and PAC-HELO's
# authored 8007 as B.R. LONG's board (HPA-1251); both blank 8004 frames stay in their fighter packs.
SIGNS = {"zaku": {8001, 8005, 8006, 8007}, "pachelo": {8001, 8005, 8006, 8007}}


def export_packs():
    def load(name):
        return json.loads((GENERATED / name).read_text(encoding="utf8"))

    def files(entries, prefix):
        return {f"{prefix}-{e['index']}": (PUBLIC / e["filename"]).read_bytes() for e in entries}

    ui, select, t2 = load("ui.json"), load("select.json"), load("t2.json")
    boot_images = {"text": (PUBLIC / "text.png").read_bytes(),
                   **{f"en-{stocks}": (PUBLIC / f"en/{stocks}.png").read_bytes() for stocks in range(7, 11)},
                   **files(ui["images"], "ui"),
                   **files(select["images"], "select"), **files(t2["images"], "t2")}
    boot_sounds = {**files(ui["sounds"], "kgt-sound"), **files(select["sounds"], "select-sound"),
                   **files(t2["sounds"], "t2-sound")}
    sign_images = {}
    out = {}
    for who in ["ryuko", *FIGHTERS, "shuwa"]:
        data = load("assets.json" if who == "ryuko" else f"{who}.json")
        records = [bytes(r) for actions in data["select"]["actions"].values() for r in actions]
        shown = {u16(r, 3) & 8191 for r in records if r[0] == 0x0c}
        signs = SIGNS.get(who, set())
        played = {u16(r, 2) for r in records if r[0] == 0x03}
        boot_images.update(files([e for e in data["images"] if e["index"] in shown], who))
        boot_sounds.update(files([e for e in data["sounds"] if e["index"] in played], f"{who}-sound"))
        sign_images.update(files([e for e in data["images"] if e["index"] in signs], who))
        rest = (files([e for e in data["images"] if e["index"] not in shown and e["index"] not in signs], who),
                files([e for e in data["sounds"] if e["index"] not in played], f"{who}-sound"))
        if any(rest):
            out[f"fighter-{who}"] = rest
    out["boot"] = (boot_images, boot_sounds)
    out["mode-select"] = (sign_images, {})
    for stage, data in load("stages.json").items():
        out[f"stage-{stage}"] = (files(data["images"], stage), {})
    for path in sorted((GENERATED / "demos").glob("*.json")):
        n, demo = path.stem, load(f"demos/{path.name}")
        content = (files(demo["images"], f"demo{n}"), files(demo["sounds"], f"demo{n}-sound"))
        if any(content):
            out[f"demo-{n}"] = content
    packs = PUBLIC / "packs"
    packs.mkdir(exist_ok=True)
    for name, (images, sounds) in out.items():
        write_pack(packs / f"{name}.bin", images, sounds)
    for path in packs.glob("*.bin"):
        if path.stem not in out:
            path.unlink()
    # The bucket's version prefix: bun run upload:r2 publishes these files under it (upload_r2.sh).
    files = published_files()
    write_json(GENERATED / "assets-version.json", dict(version=assets_version(files), files=files))


def inputs():
    """What the export reads: this script, the committed art (authored_art()), the handoff's files by
    name, size and time, and the DOM's art paths."""
    digest = hashlib.sha256(Path(__file__).read_bytes())
    for name in authored_art():
        digest.update((ROOT / name).read_bytes())
    for path in sorted(RESEARCH.rglob("*")):
        if path.is_file():
            stat = path.stat()
            digest.update(f"{path.relative_to(RESEARCH)}\0{stat.st_size}\0{stat.st_mtime_ns}\0".encode("utf8"))
    for name in dom_art():
        digest.update(f"{name}\0".encode("utf8"))
    return digest.hexdigest()


def exporter():
    """This script's fingerprint: the part of inputs() a git checkout can reproduce —
    the script itself and the committed art it reads (authored_art(), in order)."""
    digest = hashlib.sha256(Path(__file__).read_bytes())
    for name in authored_art():
        digest.update((ROOT / name).read_bytes())
    return digest.hexdigest()


def up_to_date(stamp, key):
    """Whether the last export's outputs still stand: the inputs stamp matches, the fixtures are in
    place, the standalone CHAOS sign exists, and the manifest parses with every published file still
    hashing to the version it names. A drifted file or a manifest that will not parse exports again
    rather than trust stale output."""
    if not stamp.exists() or stamp.read_text() != key:
        return False
    if not FIXTURES.is_dir() or not any(FIXTURES.iterdir()):
        return False
    if not (PUBLIC / "zaku/8007.png").is_file() or not (PUBLIC / "pachelo/8007.png").is_file():
        return False
    try:
        manifest = json.loads((GENERATED / "assets-version.json").read_text(encoding="utf8"))
        return assets_version(manifest["files"]) == manifest["version"]
    except Exception:
        return False


if __name__ == "__main__":
    # Its outputs stand while nothing it reads has changed since the last export.
    stamp = GENERATED / ".inputs"
    key = inputs()
    if up_to_date(stamp, key):
        print("Assets are up to date.")
    else:
        stamp.unlink(missing_ok=True)
        main()
        stamp.write_text(key)
    # The bundle's name in R2: upload_r2.sh refuses an export whose .exporter is not
    # the checkout's fingerprint.sh, and files it under bundles/<.exporter>/.
    (GENERATED / ".exporter").write_text(exporter())
