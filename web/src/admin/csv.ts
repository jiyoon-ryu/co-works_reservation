const cell = (v: string): string => (/[",\n]/.test(v) ? `"${v.replaceAll('"', '""')}"` : v);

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
