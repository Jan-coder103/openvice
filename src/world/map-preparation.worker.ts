import { mapBuffers } from './map-preparation-buffers.ts';
import { prepareMapData } from './map-preparation-kernel.ts';
import type { PreparationReply, PreparationRequest } from './map-preparation-kernel.ts';

const port = globalThis as unknown as {
  onmessage: (event: MessageEvent<PreparationRequest>) => void;
  postMessage(message: PreparationReply, transfer?: Transferable[]): void;
};
port.onmessage = ({ data: request }) => {
  try {
    const data = prepareMapData(request);
    port.postMessage({ ok: true, data }, mapBuffers(data));
  } catch (error) {
    port.postMessage({ ok: false, message: error instanceof Error ? error.message : String(error) });
  }
};
