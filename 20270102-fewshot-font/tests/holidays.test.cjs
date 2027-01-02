// 공휴일 계산 확인: node tests/holidays.test.cjs
const assert = require("assert"), fs = require("fs"), path = require("path"), vm = require("vm");
vm.runInThisContext(fs.readFileSync(path.join(__dirname, "../web/holidays.js"), "utf8"));
const list = y => [...holidays(y)].sort((a, b) => a.split("-")[0] - b.split("-")[0] || a.split("-")[1] - b.split("-")[1]).join(" ");

// 2027년 월력요항: 설날 2/6~8, 추석 9/14~16, 대체 2/9 · 5/3 · 7/19 · 8/16 · 10/4 · 10/11 · 12/27
assert.equal(list(2027), "1-1 2-6 2-7 2-8 2-9 3-1 5-1 5-3 5-5 5-13 6-6 7-17 7-19 8-15 8-16 9-14 9-15 9-16 10-3 10-4 10-9 10-11 12-25 12-27");
// 2025년: 어린이날과 부처님오신날이 겹쳐 5/6, 추석이 일요일과 겹쳐 10/8. 노동절·제헌절은 아직 공휴일이 아님 (임시공휴일 1/27은 계산 못 함)
assert.equal(list(2025), "1-1 1-28 1-29 1-30 3-1 3-3 5-5 5-6 6-6 8-15 10-3 10-5 10-6 10-7 10-8 10-9 12-25");
console.log("공휴일 확인 통과");
