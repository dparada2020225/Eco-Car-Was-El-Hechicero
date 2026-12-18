// Solo los tipos de lo que src/demo/servidor.ts exporta (para no meter el código del Worker en la revisión de tipos de la interfaz).
export declare const CREDENCIALES_DEMO: {
  correo: string;
  contrasena: string;
  pinDueno: string;
  colaboradores: { nombre: string; pin: string }[];
};
export declare function instalarDemo(): Promise<void>;
export declare function reiniciarDemo(): void;
