/*
 * Background remover that runs in the browser: no upload, no account, no API key.
 * Uses Transformers.js with a small segmentation model. The model (about 45 MB) is downloaded once
 * from the Hugging Face hub the first time and then kept in the browser cache.
 * This module is loaded on demand, so the rest of the app doesn't pay for it.
 */

// The ONNX runtime files are served from this site instead of a third-party CDN.
import ortWasm from '../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.asyncify.wasm?url';
import ortMjs from '../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.asyncify.mjs?url';

export const MODEL = 'briaai/RMBG-1.4';

type Status = (text: string) => void;
type TF = typeof import('@huggingface/transformers');
interface Tool {
  tf: TF;
  model: Awaited<ReturnType<TF['AutoModel']['from_pretrained']>>;
  processor: Awaited<ReturnType<TF['AutoProcessor']['from_pretrained']>>;
}

let tool: Promise<Tool> | null = null;

async function load(status: Status): Promise<Tool> {
  const tf = await import('@huggingface/transformers');
  const wasm = tf.env.backends.onnx.wasm;
  if (wasm) wasm.wasmPaths = { wasm: new URL(ortWasm, location.href).href, mjs: new URL(ortMjs, location.href).href };
  const files = new Map<string, [number, number]>();
  const progress_callback = (e: { status: string; file?: string; loaded?: number; total?: number }) => {
    if (e.status !== 'progress' || !e.file || !e.total) return;
    files.set(e.file, [e.loaded ?? 0, e.total]);
    let got = 0, all = 0;
    for (const [l, t] of files.values()) (got += l), (all += t);
    status(`Downloading the cut-out tool (first time only): ${Math.round((got / all) * 100)}%`);
  };
  // RMBG-1.4 isn't a stock Transformers.js architecture: load it as a custom model, with its preprocessing spelled out
  const [model, processor] = await Promise.all([
    tf.AutoModel.from_pretrained(MODEL, { config: { model_type: 'custom' } as never, dtype: 'q8', device: 'wasm', progress_callback }),
    tf.AutoProcessor.from_pretrained(MODEL, {
      config: {
        do_normalize: true, do_pad: false, do_rescale: true, do_resize: true,
        image_mean: [0.5, 0.5, 0.5], image_std: [1, 1, 1], feature_extractor_type: 'ImageFeatureExtractor',
        resample: 2, rescale_factor: 1 / 255, size: { width: 1024, height: 1024 },
      } as never,
    }),
  ]);
  return { tf, model, processor };
}

/** Cut the subject out of a picture. Returns a PNG data URL with a transparent background. */
export async function removeBackground(src: string, status: Status, maxSide = 1200): Promise<string> {
  status('Loading the cut-out tool…');
  tool ??= load(status).catch((e) => {
    tool = null;
    throw e;
  });
  const { tf, model, processor } = await tool;

  const img = await new Promise<HTMLImageElement>((ok, bad) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = bad;
    i.src = src;
  });
  const k = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
  const cv = document.createElement('canvas');
  cv.width = Math.round(img.naturalWidth * k);
  cv.height = Math.round(img.naturalHeight * k);
  cv.getContext('2d', { willReadFrequently: true })!.drawImage(img, 0, 0, cv.width, cv.height);

  status('Cutting out the portrait…');
  const image = tf.RawImage.fromCanvas(cv);
  const { pixel_values } = await processor(image);
  const { output } = await model({ input: pixel_values });
  const mask = await tf.RawImage.fromTensor(output[0].mul(255).to('uint8')).resize(cv.width, cv.height);

  /* the mask becomes the picture's alpha channel */
  const ctx = cv.getContext('2d', { willReadFrequently: true })!;
  const px = ctx.getImageData(0, 0, cv.width, cv.height);
  for (let i = 0; i < mask.data.length; i++) px.data[4 * i + 3] = mask.data[i];
  ctx.putImageData(px, 0, 0);
  return cv.toDataURL('image/png');
}
