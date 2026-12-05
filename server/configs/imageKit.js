import ImageKit from "@imagekit/nodejs";

const imagekit = new ImageKit({
    privateKey: process.env.IK_PRIVATE_KEY,
});

export default imagekit;