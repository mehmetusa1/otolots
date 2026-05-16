import { ethers } from "ethers";

const addrLower = "0xE7b52B29Fae68fD1a0Bf5c4AC490E97CF46024e".toLowerCase();
console.log("lowercase:", addrLower);
console.log("correct checksum:", ethers.getAddress(addrLower));
