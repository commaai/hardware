// flash.py runs this from its qdl.js checkout: bun up_flash.js <programmer> <partition>=<image>...
// flashes each image to its partition (e.g. system_a, userdata) in one firehose session, then makes slot a active and resets.
// all of slot b too: makes the slot active that the DUT loads its firmware from
import { webusb } from "usb";
import { qdlDevice } from "./src/qdl.js";
import { usbClass } from "./src/usblib.js";

const ABL_INACTIVE = "4114b077-005d-4e12-ac8c-b493bda684fb";  // abl's partition type on the slot that isn't used
const [programmer, ...images] = process.argv.slice(2);
navigator.usb = webusb;
const qdl = new qdlDevice(await Bun.file(programmer).arrayBuffer());
await qdl.connect(new usbClass());

for (const arg of images) {
  const [partition, path] = arg.split("=");
  const start = performance.now();
  // a sparse image is flashed onto an erased partition, but erasing all of userdata takes longer than firehose waits, and
  // a fresh ext4 never reads the blocks it leaves out
  if (!await qdl.flashBlob(partition, Bun.file(path), undefined, partition !== "userdata")) throw new Error(`flashing ${partition} failed`);
  console.info(`flashed ${partition} in ${((performance.now() - start) / 1000).toFixed(1)}s`);
}
// setActiveSlot only moves the flags, the firmware is picked by partition type, and some DUTs only boot if both agree
const allOfB = ["abl_b", "boot_b", "system_b", "tz_b", "xbl_b"].every((p) => images.some((i) => i.startsWith(`${p}=`)));
const slot = allOfB && (await qdl.detectPartition("abl_a"))[2]?.type === ABL_INACTIVE ? "b" : "a";
if (!await qdl.setActiveSlot(slot)) throw new Error(`setting slot ${slot} active failed`);
await qdl.reset();
process.exit(0);
