// Adaptador mínimo de la API de D1 sobre sql.js (SQLite en WebAssembly), solo para la demo.
import type { Database, SqlValue } from "sql.js";

type Valor = SqlValue;

function limpiar(params: unknown[]): Valor[] {
  return params.map((p) => (p === undefined ? null : typeof p === "boolean" ? Number(p) : (p as Valor)));
}

class Sentencia {
  constructor(
    private db: Database,
    private sqlTexto: string,
    private params: unknown[] = [],
  ) {}

  bind(...params: unknown[]) {
    return new Sentencia(this.db, this.sqlTexto, params);
  }

  private ejecutar(): { columnas: string[]; filas: Valor[][] } {
    const st = this.db.prepare(this.sqlTexto);
    try {
      st.bind(limpiar(this.params));
      const filas: Valor[][] = [];
      while (st.step()) filas.push(st.get());
      return { columnas: st.getColumnNames(), filas };
    } finally {
      st.free();
    }
  }

  async all() {
    const { columnas, filas } = this.ejecutar();
    const results = filas.map((f) => Object.fromEntries(columnas.map((c, i) => [c, f[i]])));
    return { results, success: true, meta: { changes: this.db.getRowsModified() } };
  }

  async raw() {
    return this.ejecutar().filas;
  }

  async first(columna?: string) {
    const { results } = await this.all();
    const fila = results[0] as Record<string, unknown> | undefined;
    if (!fila) return null;
    return columna ? fila[columna] : fila;
  }

  async run() {
    return this.all();
  }
}

export class D1SqlJs {
  constructor(public db: Database) {}

  prepare(sqlTexto: string) {
    return new Sentencia(this.db, sqlTexto);
  }

  async batch(sentencias: Sentencia[]) {
    this.db.run("BEGIN");
    try {
      const resultados: unknown[] = [];
      for (const s of sentencias) resultados.push(await s.all());
      this.db.run("COMMIT");
      return resultados;
    } catch (e) {
      this.db.run("ROLLBACK");
      throw e;
    }
  }

  async exec(sqlTexto: string) {
    this.db.exec(sqlTexto);
    return { count: 0, duration: 0 };
  }
}
