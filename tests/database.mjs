export function database() {
  const docs = new Map();
  const db = {
    docs,
    db: { stats: async () => ({ dataSize: 400000000, indexSize: 40000000 }) },
    client: {
      withSession: (fn) =>
        fn({
          withTransaction: async (work) => {
            const original = structuredClone(docs);
            try {
              return await work();
            } catch (error) {
              docs.clear();
              original.forEach((v, k) => docs.set(k, v));
              throw error;
            }
          },
        }),
    },
    findOneAndUpdate(q, u) {
      let d = docs.get(q._id) || { _id: q._id, ...u.$setOnInsert };
      if (u.$inc) d.count = (d.count || 0) + 1;
      docs.set(q._id, d);
      return structuredClone(d);
    },
    findOne(q) {
      const d = docs.get(q._id);
      return d && (!q.owner || (q.owner === d.owner && d.expires > new Date()))
        ? structuredClone(d)
        : null;
    },
    find(q) {
      const rows = [...docs.values()]
        .filter((d) => d._id > q._id.$gt && d._id < q._id.$lt)
        .sort((a, b) => (a._id < b._id ? -1 : 1));
      return {
        sort: () => ({ limit: (n) => structuredClone(rows.slice(0, n)) }),
      };
    },
    insertOne(d) {
      if (docs.has(d._id)) throw Error("duplicate");
      docs.set(d._id, structuredClone(d));
    },
    deleteMany() {},
    deleteOne(q) {
      docs.delete(q._id);
    },
    bulkWrite(ops) {
      for (const { replaceOne: r } of ops)
        docs.set(r.filter._id, structuredClone(r.replacement));
    },
    updateOne(q, u) {
      const d = docs.get(q._id);
      if (u.$max?.idleUntil) {
        if (!d || !(d.idleUntil > q.idleUntil.$gt)) return { matchedCount: 0 };
        if (d.idleUntil < u.$max.idleUntil) d.idleUntil = u.$max.idleUntil;
        return { matchedCount: 1 };
      }
      if (
        !d ||
        d.version !== q.version ||
        (q.schema === 2 ? d.schema !== 2 : d.schema !== undefined)
      )
        return { matchedCount: 0 };
      Object.assign(d, u.$set);
      if (u.$unset) delete d.data;
      d.version += u.$inc.version;
      return { matchedCount: 1 };
    },
  };
  return db;
}
