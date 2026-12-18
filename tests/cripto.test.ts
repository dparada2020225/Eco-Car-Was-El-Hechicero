import { describe, expect, it } from "vitest";
import { firmarToken, hashSecreto, leerToken, verificarSecreto } from "../src/worker/cripto";
import { crearJwtCuentaServicio, SCOPE_SHEETS, URL_TOKEN } from "../src/worker/google";
// @ts-expect-error módulo .mjs sin tipos
import { hashSecreto as hashDelScript } from "../scripts/hash-secreto.mjs";

describe("contraseñas y PIN con PBKDF2", () => {
  it("verifica el secreto correcto y rechaza el incorrecto", async () => {
    const h = await hashSecreto("1234", 1000);
    expect(h.startsWith("pbkdf2-sha256$1000$")).toBe(true);
    expect(await verificarSecreto("1234", h)).toBe(true);
    expect(await verificarSecreto("1235", h)).toBe(false);
    expect(await verificarSecreto("1234", null)).toBe(false);
    expect(await verificarSecreto("1234", "basura")).toBe(false);
  });

  it("el hash del script crear-dueno es compatible con el Worker", async () => {
    const h: string = await hashDelScript("contraseña-del-dueño", 1000);
    expect(await verificarSecreto("contraseña-del-dueño", h)).toBe(true);
  });
});

describe("tokens firmados", () => {
  const secreto = "un-secreto-de-pruebas-suficiente";
  it("lee un token válido y rechaza alterados o vencidos", async () => {
    const t = await firmarToken({ uid: 1, exp: Date.now() + 1000 }, secreto);
    expect(await leerToken(t, secreto)).toMatchObject({ uid: 1 });
    expect(await leerToken(t, "otro-secreto-distinto-123")).toBeNull();
    expect(await leerToken(t.slice(0, -2) + "xx", secreto)).toBeNull();
    const vencido = await firmarToken({ uid: 1, exp: Date.now() - 1 }, secreto);
    expect(await leerToken(vencido, secreto)).toBeNull();
  });
});

describe("JWT RS256 para Google", () => {
  it("firma un JWT válido con el scope de Sheets", async () => {
    const par = (await crypto.subtle.generateKey(
      { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
      true,
      ["sign", "verify"],
    )) as CryptoKeyPair;
    const pkcs8 = Buffer.from(await crypto.subtle.exportKey("pkcs8", par.privateKey)).toString("base64");
    // Como viene en .dev.vars: una sola línea con \n escritos
    const pem = `-----BEGIN PRIVATE KEY-----\\n${pkcs8.match(/.{1,64}/g)!.join("\\n")}\\n-----END PRIVATE KEY-----\\n`;
    const jwt = await crearJwtCuentaServicio("respaldo@ejemplo.iam.gserviceaccount.com", pem, 1_700_000_000_000);
    const [h, p, f] = jwt.split(".");
    const ok = await crypto.subtle.verify(
      "RSASSA-PKCS1-v1_5",
      par.publicKey,
      Buffer.from(f, "base64url"),
      new TextEncoder().encode(`${h}.${p}`),
    );
    expect(ok).toBe(true);
    expect(JSON.parse(Buffer.from(h, "base64url").toString())).toEqual({ alg: "RS256", typ: "JWT" });
    expect(JSON.parse(Buffer.from(p, "base64url").toString())).toEqual({
      iss: "respaldo@ejemplo.iam.gserviceaccount.com",
      scope: SCOPE_SHEETS,
      aud: URL_TOKEN,
      iat: 1_700_000_000,
      exp: 1_700_003_600,
    });
  });
});
