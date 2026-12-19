// SPDX-License-Identifier: MIT
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { pathToFileURL } from 'node:url';

// Both renderers consume the same fixed camera samples. The host owns its
// clock and scene. The offline review supplies an isolated studio by default.
export async function movie({ browser, ffmpeg = 'ffmpeg', html, out, flight, frames, host }) {
  const { fps, width, height } = flight;
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  let session;
  try {
    if (host) session = await host(page, flight);
    else {
      await page.goto(pathToFileURL(html).href);
      if (!await page.evaluate(() => !!window.renderFrame)) throw Error('Studio WebGL failed to load');
    }
    async function* images() {
      for (const [i, pose] of frames.entries()) {
        const data = session ? await session.frame(pose, i)
          : await page.evaluate(p => window.renderFrame(p), pose);
        if (!data?.startsWith('data:image/png;base64,')) throw Error('Expected a PNG at frame ' + i);
        const bytes = Buffer.from(data.slice(22), 'base64');
        if (bytes.readUInt32BE(16) !== width || bytes.readUInt32BE(20) !== height)
          throw Error('Render size differs from camera recipe at frame ' + i);
        yield bytes;
      }
    }
    const child = spawn(ffmpeg, ['-loglevel', 'error', '-n', '-f', 'image2pipe', '-framerate',
      String(fps), '-vcodec', 'png', '-i', '-', '-an', '-c:v', 'libx264', '-crf', '17',
      '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out],
    { windowsHide: true, stdio: ['pipe', 'ignore', 'inherit'] });
    try {
      const [[code]] = await Promise.all([once(child, 'close'), pipeline(Readable.from(images()), child.stdin)]);
      if (code !== 0) throw Error('FFmpeg failed. Check the executable and libx264 support');
    } catch (error) {
      child.kill();
      throw error;
    }
  } finally {
    await page.close();
    await session?.close?.();
  }
}
