import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, put } from "../api";
import { MODULOS, type Modulo } from "../../shared/modulos";
import { fechaHoraGuatemala } from "../../shared/fechas";
import { Cargando, MensajeError } from "../componentes/ui";
import { Encabezado, Interruptor } from "../componentes/campos";
import { IconoEscudo } from "../componentes/Iconos";

interface VistaSuperadmin {
  modulos: { clave: Modulo; nombre: string; descripcion: string; requiere: Modulo[]; activo: boolean }[];
  sistema: {
    conteos: Record<string, number>;
    ultimoRespaldo: { iniciadoEn: string; ok: boolean; mensaje: string | null } | null;
  };
}

const GRUPOS: { titulo: string; claves: Modulo[] }[] = [
  { titulo: "Lo básico", claves: ["cobros", "historial", "cierre", "respaldo"] },
  { titulo: "Clientes y ventas", claves: ["clientes", "whatsapp", "cobros_avanzados", "paquetes", "citas"] },
  { titulo: "Administración", claves: ["inventario", "gastos", "estadisticas"] },
  { titulo: "Internet", claves: ["pagina_publica"] },
];

const NOMBRES_CONTEO: [string, string][] = [
  ["lavados", "Lavados"],
  ["usuarios", "Usuarios activos"],
  ["clientes", "Clientes"],
  ["inventario", "Cosas en inventario"],
  ["gastos", "Gastos"],
  ["citas", "Citas"],
];

/** Panel solo para el súper admin: prender y apagar módulos. */
export function SuperAdmin() {
  const cliente = useQueryClient();
  const datos = useQuery({ queryKey: ["superadmin"], queryFn: () => api<VistaSuperadmin>("/superadmin") });
  const cambiar = useMutation({
    mutationFn: ({ clave, activo }: { clave: Modulo; activo: boolean }) => put(`/superadmin/modulos/${clave}`, { activo }),
    onSuccess: () => {
      cliente.invalidateQueries({ queryKey: ["superadmin"] });
      cliente.invalidateQueries({ queryKey: ["acceso"] });
    },
  });

  const porClave = new Map(datos.data?.modulos.map((m) => [m.clave, m]));
  return (
    <div className="mx-auto max-w-5xl space-y-5 p-3 sm:p-4">
      <Encabezado titulo="Súper admin">
        <span className="flex items-center gap-2 rounded-full bg-secundario-100 px-4 py-2 font-bold text-secundario-800">
          <IconoEscudo tam={20} /> Solo tú ves esta pantalla
        </span>
      </Encabezado>
      <p className="text-lg text-stone-600">
        Prende solo lo que el negocio usa. Apagar un módulo esconde sus pantallas, pero no borra nada: si lo vuelves a prender, todo
        sigue ahí. El dinero de los módulos apagados se sigue contando en el cierre.
      </p>
      {datos.isLoading && <Cargando />}
      <MensajeError error={datos.error} />
      <MensajeError error={cambiar.error} />

      {datos.data && (
        <>
          {GRUPOS.map((g) => (
            <section key={g.titulo} className="space-y-2">
              <h2 className="text-xl font-black text-stone-700">{g.titulo}</h2>
              <ul className="divide-y divide-stone-200 overflow-hidden rounded-3xl bg-white ring-2 ring-stone-200">
                {g.claves.map((clave) => {
                  const m = porClave.get(clave);
                  if (!m) return null;
                  const ocupado = cambiar.isPending && cambiar.variables?.clave === clave;
                  const apagadoPor = m.requiere.filter((r) => !porClave.get(r)?.activo);
                  return (
                    <li key={clave} className="flex items-center gap-4 p-4">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 text-lg font-extrabold">
                          {m.nombre}
                          {m.activo ? (
                            <span className="rounded-full bg-primario-100 px-2 py-0.5 text-sm font-bold text-primario-800">Prendido</span>
                          ) : (
                            <span className="rounded-full bg-stone-100 px-2 py-0.5 text-sm font-bold text-stone-600">Apagado</span>
                          )}
                        </div>
                        <p className="text-base text-stone-600">{m.descripcion}</p>
                        {m.requiere.length > 0 && (
                          <p className={`text-sm ${apagadoPor.length && !m.activo ? "font-bold text-amber-700" : "text-stone-500"}`}>
                            Necesita: {m.requiere.map((r) => MODULOS[r].nombre).join(", ")}
                          </p>
                        )}
                      </div>
                      <Interruptor
                        etiqueta={m.nombre}
                        activo={m.activo}
                        deshabilitado={ocupado}
                        alCambiar={(activo) => cambiar.mutate({ clave, activo })}
                      />
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}

          <section className="space-y-2">
            <h2 className="text-xl font-black text-stone-700">El sistema</h2>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {NOMBRES_CONTEO.map(([k, nombre]) => (
                <div key={k} className="rounded-2xl bg-white p-4 ring-2 ring-stone-200">
                  <div className="text-sm font-bold text-stone-500">{nombre}</div>
                  <div className="text-2xl font-black tabular-nums">{datos.data.sistema.conteos[k] ?? 0}</div>
                </div>
              ))}
            </div>
            <p className="text-base text-stone-600">
              Último respaldo:{" "}
              {datos.data.sistema.ultimoRespaldo
                ? `${datos.data.sistema.ultimoRespaldo.ok ? "correcto" : "falló"} · ${fechaHoraGuatemala(datos.data.sistema.ultimoRespaldo.iniciadoEn)}`
                : "todavía ninguno"}
            </p>
          </section>
        </>
      )}
    </div>
  );
}
