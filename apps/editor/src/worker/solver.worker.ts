/** The solver worker: a full solve takes seconds on a 1,000-block page, so it runs off the main thread. */
import { createSolverHost } from './handler';
import type { WorkerReply, WorkerRequest } from './protocol';

interface WorkerScope {
  addEventListener(type: 'message', listener: (event: MessageEvent<WorkerRequest>) => void): void;
  postMessage(message: WorkerReply): void;
}

const host = createSolverHost();
const scope = self as unknown as WorkerScope;

scope.addEventListener('message', (event) => {
  scope.postMessage(host.handle(event.data));
});
