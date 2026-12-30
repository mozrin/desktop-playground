import { resolve4 } from "node:dns/promises";
import { createServer } from "node:http";
import { BlockList, connect } from "node:net";

// Only public IPv4 addresses can be used for Firefox's HTTPS connections.
const blocked = new BlockList();
for (const range of [
  "0.0.0.0/8", "10.0.0.0/8", "100.64.0.0/10", "127.0.0.0/8", "169.254.0.0/16",
  "172.16.0.0/12", "192.0.0.0/24", "192.0.2.0/24", "192.88.99.0/24", "192.168.0.0/16",
  "198.18.0.0/15", "198.51.100.0/24", "203.0.113.0/24", "224.0.0.0/3",
]) {
  const [address, bits] = range.split("/");
  blocked.addSubnet(address, Number(bits));
}

export async function browserEgress() {
  const server = createServer((_request, response) => response.writeHead(403).end());
  server.maxConnections = 96;
  server.on("connect", async (request, client, head) => {
    client.on("error", () => client.destroy());
    try {
      const authority = request.url ?? "";
      if (!/^[a-z0-9.-]+:443$/i.test(authority)) {
        throw new Error("HTTPS only");
      }
      const host = authority.slice(0, -4);
      const addresses = await resolve4(host);
      if (addresses.some(address => blocked.check(address)) || !addresses.length || client.destroyed) {
        throw new Error("Private destination");
      }
      // Connect to the checked address directly. A second DNS lookup could change it.
      const upstream = connect({ host: addresses[0], port: 443, family: 4 });
      upstream.setTimeout(25000, () => upstream.destroy());
      upstream.on("error", () => client.destroy());
      upstream.on("close", () => client.destroy());
      client.on("close", () => upstream.destroy());
      upstream.once("connect", () => {
        client.write("HTTP/1.1 200 Connection Established\r\n\r\n");
        upstream.write(head);
        client.pipe(upstream).pipe(client);
      });
    } catch {
      client.end("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n");
    }
  });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") {
    throw new Error("Missing browser network");
  }
  return "http://127.0.0.1:" + address.port;
}
