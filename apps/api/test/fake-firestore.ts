type Data = Record<string, unknown>;

/** The parts of Firestore the API uses, over a map of `collection/id` to data. Transactions run one at a time. */
export function fakeFirestore(docs: Map<string, Data>) {
  const snapshot = (path: string) => ({ id: path.split("/")[1]!, exists: docs.has(path), data: () => docs.get(path) });
  const docRef = (path: string) => ({
    path,
    id: path.split("/")[1]!,
    get: async () => snapshot(path),
    set: async (value: Data, options?: { merge?: boolean }) => void docs.set(path, options?.merge ? { ...docs.get(path), ...value } : value),
    delete: async () => void docs.delete(path),
  });
  type Ref = ReturnType<typeof docRef>;

  const query = (name: string, apply: (rows: ReturnType<typeof snapshot>[]) => ReturnType<typeof snapshot>[]) => ({
    where: (field: string, _op: "==", value: unknown) => query(name, (rows) => apply(rows).filter((r) => r.data()?.[field] === value)),
    orderBy: (field: string, _direction: "desc") => query(name, (rows) => apply(rows).sort((a, b) => String(b.data()?.[field]).localeCompare(String(a.data()?.[field])))),
    limit: (n: number) => query(name, (rows) => apply(rows).slice(0, n)),
    select: (...fields: string[]) =>
      query(name, (rows) => apply(rows).map((r) => ({ ...r, data: () => Object.fromEntries(Object.entries(r.data() ?? {}).filter(([k]) => fields.includes(k))) }))),
    get: async () => ({ docs: apply([...docs.keys()].filter((path) => path.startsWith(`${name}/`)).map(snapshot)) }),
  });

  let nextId = 0;
  let last: Promise<unknown> = Promise.resolve();
  return {
    collection: (name: string) => ({ ...query(name, (rows) => rows), doc: (id = String(++nextId).padStart(20, "0")) => docRef(`${name}/${id}`) }),
    runTransaction: <T>(run: (tx: unknown) => Promise<T>): Promise<T> => {
      const tx = { get: (ref: Ref) => ref.get(), set: (ref: Ref, value: Data) => void docs.set(ref.path, value), delete: (ref: Ref) => void docs.delete(ref.path) };
      const result = last.then(() => run(tx));
      last = result.catch(() => {});
      return result;
    },
  };
}
