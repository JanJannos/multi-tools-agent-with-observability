import { createDataSource } from "./createDataSource";

export const checkPostgres = async (connectionUrl: string): Promise<string> => {
  const dataSource = createDataSource([], connectionUrl);
  try {
    await dataSource.initialize();
    await dataSource.query("SELECT 1");
    await dataSource.destroy();
    return "reachable";
  } catch {
    if (dataSource.isInitialized) await dataSource.destroy();
    return "unreachable";
  }
};
