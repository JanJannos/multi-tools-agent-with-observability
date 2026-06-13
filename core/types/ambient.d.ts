declare module "convert-units" {
  interface Converter {
    from: (unit: string) => { to: (unit: string) => number };
  }
  const convert: (value: number) => Converter;
  export default convert;
}
