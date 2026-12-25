import { promises as dns } from "node:dns";
import { BlockList } from "node:net";
import { SendProviderError } from "src/send-providers/send-provider";

const blockedIpv4 = new BlockList();
for (const [network, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.88.99.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 3],
] as const) {
  blockedIpv4.addSubnet(network, prefix, "ipv4");
}

// Everything outside 2000::/3, plus the ranges inside it that aren't public or that wrap an IPv4 address.
const blockedIpv6 = new BlockList();
for (const [network, prefix] of [
  ["::", 3],
  ["4000::", 2],
  ["8000::", 1],
  ["2001::", 23],
  ["2001:db8::", 32],
  ["2002::", 16],
  ["3fff::", 20],
] as const) {
  blockedIpv6.addSubnet(network, prefix, "ipv6");
}

export function isPublicAddress(address: string, family: number): boolean {
  return family === 6
    ? !blockedIpv6.check(address, "ipv6")
    : !blockedIpv4.check(address, "ipv4");
}

export function allowsPrivateSmtpHosts(): boolean {
  return process.env.SMTP_ALLOW_PRIVATE_HOSTS === "true";
}

/** Resolves a host to the one address to connect to. Looking it up again would allow DNS rebinding. */
export async function resolveSmtpAddress(host: string): Promise<string> {
  const addresses = await dns
    .lookup(host, { all: true, order: "ipv4first" })
    .catch(() => []);
  const [first] = addresses;

  if (!first) {
    throw new SendProviderError("The SMTP host could not be found.");
  }
  if (
    !allowsPrivateSmtpHosts() &&
    !addresses.every(({ address, family }) => isPublicAddress(address, family))
  ) {
    throw new SendProviderError(
      "The SMTP host points to a private network address, which isn't allowed.",
    );
  }

  return first.address;
}
