/** Run `work` over every item, at most `limit` at a time. Rejects on the first failure. */
export async function inParallel<T>(items: Iterable<T>, work: (item: T) => Promise<unknown>, limit = 16) {
  const queue = [...items];
  let next = 0;
  const worker = async () => {
    while (next < queue.length) await work(queue[next++]!);
  };
  await Promise.all(Array.from({ length: Math.min(limit, queue.length) }, worker));
}
