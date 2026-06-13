import { DataSource, type EntitySchema, type MixedList } from "typeorm";

type EntityClass = new (...args: never[]) => unknown;

export const createDataSource = (
  entities: MixedList<EntityClass | EntitySchema>,
  url: string,
): DataSource =>
  new DataSource({
    type: "postgres",
    url,
    entities,
    synchronize: false,
    logging: false,
  });
