import Phaser from 'phaser';
import { ASSET_BASE } from './assetBase';
import { bytesOf, parsePack } from './packs';

// Where a pack is served: beside the art and sounds it packs.
export const packUrl = (name: string) => `${ASSET_BASE}packs/${name}.bin`;

// A pack's decoded entries, by the cache keys they register under.
interface Decoded {
  images: Map<string, HTMLImageElement>;
  sounds: Map<string, AudioBuffer>;
}

const revoke = (urls: string[]) =>
  urls.forEach((url) => URL.revokeObjectURL(url));

// Modern browsers can take inline PNGs without creating a separate blob URL
// and request for each one. Older browsers still use the ordinary pack path.
const inlinePng = (bytes: Uint8Array & { toBase64?: () => string }) =>
  bytes.toBase64 && `data:image/png;base64,${bytes.toBase64()}`;

// A pack as one loader file (packs.ts). Its images and sounds register in one
// synchronous addToCache(), once every entry has decoded, so a pack that fails
// leaves neither cache with any of its keys.
export class PackFile extends Phaser.Loader.File {
  constructor(
    loader: Phaser.Loader.LoaderPlugin,
    name: string,
    // Whether the pack's contents are already loaded.
    private readonly resident: () => boolean,
    // Lookahead packs keep decoded sources for the scene to upload on demand.
    private readonly streamImages?: (images: Decoded['images']) => void,
  ) {
    super(loader, {
      type: 'pack',
      cache: false,
      key: name,
      url: packUrl(name),
      extension: 'bin',
      responseType: 'arraybuffer',
    });
  }

  // A resident pack is a key conflict, so the loader never queues it again.
  hasCacheConflict() {
    return this.resident();
  }

  // File.destroy() nulls `loader`; a batch suspended at an await can outlive it.
  private isQueued() {
    return Boolean(this.loader?.queue?.has(this));
  }

  // Phaser ignores the promise; a test can await it.
  async onProcess() {
    this.state = Phaser.Loader.FILE_PROCESSING;
    const urls: string[] = [];
    let decoded: Decoded | undefined;
    try {
      decoded = await this.decode(urls);
    } catch (error) {
      revoke(urls);
      this.xhrLoader = null;
      if (!this.isQueued()) return;
      console.error(error);
      // onProcessError alone never emits loaderror (File.js), which the
      // scene's overlay listens for.
      this.loader.emit(Phaser.Loader.Events.FILE_LOAD_ERROR, this);
      this.onProcessError();
      return;
    }
    this.xhrLoader = null;
    if (!decoded || !this.isQueued()) return;
    this.data = decoded;
    this.onProcessComplete();
  }

  addToCache() {
    const { images, sounds } = this.data as Decoded;
    if (this.streamImages) this.streamImages(images);
    else
      for (const [key, image] of images)
        this.loader.textureManager.addImage(key, image);
    for (const [key, buffer] of sounds)
      this.loader.cacheManager.audio.add(key, buffer);
  }

  // Phaser queues completed files in _deleteQueue until the whole batch ends,
  // so clear our payload references right after FILE_COMPLETE notification:
  // otherwise a slow lookahead download pins retired packs' images/audio.
  pendingDestroy() {
    super.pendingDestroy();
    this.data = null;
    this.xhrLoader = null;
  }

  // Nothing is published until every batch succeeds. An image load or sound
  // decode finishes asynchronously, letting the browser draw between batches.
  private async decode(urls: string[]): Promise<Decoded | undefined> {
    const pack = parsePack(this.xhrLoader!.response as ArrayBuffer);
    const images = new Map<string, HTMLImageElement>();
    const sounds = new Map<string, AudioBuffer>();
    const jobs: Promise<void>[] = [];
    // A streamed pack can contain over a thousand images. Bound each burst
    // while the arena is running, especially the costlier blob URL requests.
    const limit = this.streamImages ? 32 : Infinity;
    const finishBatch = async () => {
      const failed = (await Promise.allSettled(jobs)).find(
        (result) => result.status === 'rejected',
      );
      jobs.length = 0;
      revoke(urls);
      urls.length = 0;
      if (failed) throw failed.reason;
    };
    for (const [key, range] of Object.entries(pack.images)) {
      if (this.loader.textureManager.exists(key)) continue;
      const bytes = bytesOf(pack, range);
      let src = this.streamImages && inlinePng(bytes);
      if (!src) {
        src = URL.createObjectURL(new Blob([bytes], { type: 'image/png' }));
        urls.push(src);
      }
      const image = new Image();
      images.set(key, image);
      jobs.push(
        new Promise<void>((resolve, reject) => {
          image.onload = () => {
            image.onload = image.onerror = null;
            resolve();
          };
          image.onerror = () => {
            image.onload = image.onerror = null;
            reject(new Error(`image ${key} did not decode`));
          };
          image.src = src;
        }),
      );
      if (jobs.length === limit || (this.streamImages && urls.length === 8)) {
        await finishBatch();
        // Phaser clears its processing queue on reset and drops it on
        // destroy. A new load of the same key belongs to a different file.
        if (!this.isQueued()) return;
      }
    }
    // ponytail: WebAudio only. Without a context (HTML5 audio) the sounds are
    // skipped, so sound.add fails for them.
    const { context } = this.loader.systems.game
      .sound as Partial<Phaser.Sound.WebAudioSoundManager>;
    if (context)
      for (const [key, range] of Object.entries(pack.sounds)) {
        if (this.loader.cacheManager.audio.exists(key)) continue;
        // decodeAudioData detaches the buffer it is given, so it gets a copy.
        jobs.push(
          context
            .decodeAudioData(bytesOf(pack, range).slice().buffer)
            .then((buffer) => {
              sounds.set(key, buffer);
            }),
        );
        if (jobs.length === limit) {
          await finishBatch();
          if (!this.isQueued()) return;
        }
      }
    if (jobs.length) await finishBatch();
    return { images, sounds };
  }
}
