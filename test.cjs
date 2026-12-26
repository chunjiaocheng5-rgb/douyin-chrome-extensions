const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const rules = {};
vm.runInNewContext(fs.readFileSync("douyin-share/rules.js", "utf8"), rules);
const { classify, recipientsFor, recordKey } = rules;
for (const duration of [NaN, 0, -1, Infinity, 300.01])
  assert.equal(classify(duration, "科普"), "");
for (const [desc, kind] of [
  ["搞笑", "搞笑"],
  ["人生感悟", "思考"],
  ["科学实验", "科普"],
  ["推广 搞笑", ""],
  ["其他", ""],
])
  assert.equal(classify(300, desc), kind);
const people = [
  ["Example A", "a"],
  ["Example B", "b"],
];
const clip = { vid: "1", kind: "科普" };
const tried = { [recordKey("1", people[0])]: { state: "pending" } };
assert.equal(recipientsFor(clip, {}, []).length, 0);
assert.deepEqual([...recipientsFor(clip, tried, people)], [1]);
assert.deepEqual([...recipientsFor(clip, tried, [...people].reverse())], [0]);
assert.deepEqual(
  [...recipientsFor({ ...clip, vid: "2" }, tried, people)],
  [0, 1],
);
for (const folder of ["douyin-share", "douyin-reply"]) {
  const m = require("./" + folder + "/manifest.json");
  assert.equal(m.manifest_version, 3);
  for (const file of [
    m.background.service_worker,
    ...m.content_scripts.flatMap((x) => x.js),
  ]) {
    new vm.Script(fs.readFileSync(folder + "/" + file, "utf8"), {
      filename: file,
    });
  }
}
console.log("Checks passed");
