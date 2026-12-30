import { describe, expect, it } from "vitest";
import { firmarJwt, SCOPE_SHEETS, URL_TOKEN } from "../src/worker/respaldo/google";

async function llaveDePrueba() {
  const par = (await crypto.subtle.generateKey(
    { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
    true,
    ["sign", "verify"],
  )) as CryptoKeyPair;
  const pkcs8 = Buffer.from(await crypto.subtle.exportKey("pkcs8", par.privateKey)).toString("base64");
  // Igual que queda en un secreto: una sola línea con "\n" literales
  const pem = `-----BEGIN PRIVATE KEY-----\\n${pkcs8.match(/.{1,64}/g)!.join("\\n")}\\n-----END PRIVATE KEY-----\\n`;
  return { pem, publica: par.publicKey };
}

describe("JWT RS256 para la cuenta de servicio de Google", () => {
  it("firma un JWT válido con el scope de Sheets", async () => {
    const { pem, publica } = await llaveDePrueba();
    const jwt = await firmarJwt("respaldo@proyecto.iam.gserviceaccount.com", pem, 1_800_000_000);
    const [h = "", p = "", firma = ""] = jwt.split(".");
    const decodificar = (s: string) => JSON.parse(Buffer.from(s, "base64url").toString());
    expect(decodificar(h)).toEqual({ alg: "RS256", typ: "JWT" });
    expect(decodificar(p)).toEqual({
      iss: "respaldo@proyecto.iam.gserviceaccount.com",
      scope: SCOPE_SHEETS,
      aud: URL_TOKEN,
      iat: 1_800_000_000,
      exp: 1_800_003_600,
    });
    const valida = await crypto.subtle.verify(
      "RSASSA-PKCS1-v1_5",
      publica,
      Buffer.from(firma, "base64url"),
      new TextEncoder().encode(`${h}.${p}`),
    );
    expect(valida).toBe(true);
  });
});
