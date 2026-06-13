export const formatPayload = (value: Record<string, unknown> | string | undefined): string => {
  if (value === undefined) return "";
  if (typeof value === "string") return value;
  return JSON.stringify(value, null, 2);
};
