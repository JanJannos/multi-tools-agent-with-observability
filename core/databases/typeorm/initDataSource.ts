import type { DataSource, EntitySchema, MixedList } from "typeorm";
import { createDataSource } from "./createDataSource";

type EntityClass = new (...args: never[]) => unknown;

let dataSource: DataSource | null = null;

export const initDataSource = async (
  entities: MixedList<EntityClass | EntitySchema>,
  url: string,
): Promise<DataSource> => {
  if (dataSource?.isInitialized) return dataSource;
  dataSource = createDataSource(entities, url);
  await dataSource.initialize();
  return dataSource;
};

export const getDataSource = (): DataSource => {
  if (!dataSource?.isInitialized) {
    throw new Error("DataSource is not initialized. Call initDataSource first.");
  }
  return dataSource;
};
