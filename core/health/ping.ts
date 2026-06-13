export type Reachability = "reachable" | "unreachable";

export const pingReachable = async (url: string): Promise<Reachability> => {
  try {
    const response = await fetch(url);
    return response.ok ? "reachable" : "unreachable";
  } catch {
    return "unreachable";
  }
};
