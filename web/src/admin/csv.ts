/** 사용 목적은 학생이 쓰는 글이다. 엑셀이 수식으로 실행하지 않게 =, +, -, @로 시작하면 앞에 '를 붙인다. */
const cell = (v: string): string => {
  const safe = /^[=+\-@\t\r]./s.test(v) ? `'${v}` : v;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
};

/** 엑셀에서 한글이 깨지지 않도록 BOM을 붙인 CSV를 내려받는다. */
export const downloadCsv = (filename: string, rows: readonly (readonly string[])[]): void => {
  const text = `\uFEFF${rows.map((r) => r.map(cell).join(",")).join("\r\n")}`;
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
};
