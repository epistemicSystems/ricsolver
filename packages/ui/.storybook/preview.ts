import type { Preview } from "@storybook/react-vite";
import "../src/styles.css";

const preview: Preview = {
  parameters: {
    layout: "padded",
    options: { storySort: { order: ["Primitives", "Resolver"] } },
  },
};

export default preview;
