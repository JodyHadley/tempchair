import { test } from "node:test";
import assert from "node:assert/strict";
import { renderSql, toSqlLiteral } from "../scripts/lib/sql-literal";

test("toSqlLiteral quotes strings, arrays, dates, null and booleans", () => {
  assert.equal(toSqlLiteral("O'Brien"), "'O''Brien'");
  assert.equal(toSqlLiteral(null), "NULL");
  assert.equal(toSqlLiteral(true), "true");
  assert.equal(toSqlLiteral(4.5), "4.5");
  assert.equal(toSqlLiteral(["a", "b'c"]), "ARRAY['a','b''c']::text[]");
  assert.equal(toSqlLiteral(new Date("2026-01-02T03:04:05.000Z")), "'2026-01-02T03:04:05.000Z'");
  assert.throws(() => toSqlLiteral(Number.NaN));
});

test("renderSql replaces $10 before $1 correctly and rejects missing params", () => {
  const params = Array.from({ length: 10 }, (_, i) => "v" + (i + 1));
  assert.equal(renderSql("$1,$10", params), "'v1','v10'");
  assert.throws(() => renderSql("$2", ["x"]));
});
