import { models } from "./db.js";

// Independent scoped reads in one database cursor. Wrapping each record avoids
// collisions with stored fields and avoids a single 16 MB aggregate document.
// No cross-request cache, join fan-out, writes, truncation or pagination.
export async function snapshotReads(reads) {
  if (!reads.length) return {};
  const pipelineFor = ({ key, model, filter, sort, limit }) => {
    // Aggregations do not apply Mongoose's default select:false projection.
    const hidden = Object.fromEntries(Object.entries(models[model].schema.paths)
      .filter(([, path]) => path.options.select === false).map(([name]) => [name, 0]));
    return [
    { $match: filter },
    ...(sort ? [{ $sort: sort }] : []),
    ...(limit ? [{ $limit: limit }] : []),
    ...(Object.keys(hidden).length ? [{ $project: hidden }] : []),
    { $replaceWith: { section: { $literal: key }, record: "$$ROOT" } },
    ];
  };
  const [first, ...rest] = reads;
  const pipeline = [...pipelineFor(first), ...rest.map(read => ({
    $unionWith: { coll: models[read.model].collection.name, pipeline: pipelineFor(read) },
  }))];
  const rows = await models[first.model].aggregate(pipeline).option({ batchSize: 500 });
  const result = Object.fromEntries(reads.map(read => [read.key, []]));
  for (const { section, record } of rows) result[section].push(record);
  return result;
}
