declare const __APP_VERSION__: string;

declare module '/data/*.json?url' {
  const url: string;
  export default url;
}
