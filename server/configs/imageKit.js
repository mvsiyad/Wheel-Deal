import ImageKit from "@imagekit/nodejs";

const imagekit = new ImageKit({
  privateKey:
    process.env.IK_PRIVATE_KEY ||
    (process.env.NODE_ENV === "test" ? "test_private_key" : undefined),
});

export default imagekit;
