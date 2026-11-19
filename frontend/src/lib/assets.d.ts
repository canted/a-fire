declare module "*.webp" {
  /** Metro asset identity, or the URL emitted by the Storybook web bundler. */
  const asset: number | string;
  export default asset;
}
