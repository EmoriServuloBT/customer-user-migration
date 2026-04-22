import sql from 'mssql';
import bcrypt from 'bcryptjs';
import type { JwtUser } from '../types';

let pool: sql.ConnectionPool | null = null;

const mockUsers: JwtUser[] = [
  {
    id_jwt_usuario: 1,
    numClienteContrato: '9000001234',
    numCliente: '1234567890123',
    usuario: 'test@user.com',
    password: '$2a$10$htdkrU93LgVI99ckd0cHbuia/D9DJlZbWQFDW/XxCKwcCzD58.JES',
    fecNacimiento: '1990-01-01',
    activo: true,
    aceptoTermino: true,
    aceptoPrivacidad: true,
    email: 'test@example.com',
    nombre: 'Juan',
    apellido: 'Pérez',
  },
];

async function getPool(): Promise<sql.ConnectionPool> {
  if (pool && pool.connected) return pool;

  pool = await sql.connect({
    server: process.env.JWT_DB_SERVER!,
    port: parseInt(process.env.JWT_DB_PORT || '1433', 10),
    database: process.env.JWT_DB_DATABASE!,
    user: process.env.JWT_DB_USER!,
    password: process.env.JWT_DB_PASSWORD!,
    options: {
      encrypt: true,
      trustServerCertificate: process.env.NODE_ENV !== 'production',
    },
    pool: { max: 5, min: 0, idleTimeoutMillis: 30_000 },
    connectionTimeout: 10_000,
    requestTimeout: 10_000,
  });

  return pool;
}

export async function findUser(username: string): Promise<JwtUser | null> {
  if (process.env.NODE_ENV !== 'production' && !process.env.USE_REAL_DB) {
    return mockUsers.find(u => u.usuario === username) ?? null;
  }

  const db = await getPool();
  const result = await db
    .request()
    .input('usuario', sql.NVarChar(200), username)
    .query<JwtUser>(`
      SELECT TOP 1
        id_jwt_usuario,
        num_cliente_contrato AS numClienteContrato,
        num_cliente          AS numCliente,
        usuario,
        password,
        fec_nacimiento       AS fecNacimiento,
        activo,
        acepto_termino       AS aceptoTermino,
        acepto_privacidad    AS aceptoPrivacidad,
        email,
        nombre,
        apellido
      FROM jwt_usuario
      WHERE usuario = @usuario
    `);

  return result.recordset[0] ?? null;
}

export async function validatePassword(
  plain: string,
  hashed: string,
): Promise<boolean> {
  return bcrypt.compare(plain, hashed);
}
