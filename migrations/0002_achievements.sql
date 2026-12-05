CREATE TABLE IF NOT EXISTS achievement_unlocks (
  user_sub TEXT NOT NULL,
  achievement_id TEXT NOT NULL,
  unlocked_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  PRIMARY KEY (user_sub, achievement_id),
  FOREIGN KEY (user_sub) REFERENCES users (google_sub) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS achievement_route_clears (
  user_sub TEXT NOT NULL,
  fighter TEXT NOT NULL,
  route TEXT NOT NULL,
  PRIMARY KEY (user_sub, fighter, route),
  FOREIGN KEY (user_sub) REFERENCES users (google_sub) ON DELETE CASCADE
);
