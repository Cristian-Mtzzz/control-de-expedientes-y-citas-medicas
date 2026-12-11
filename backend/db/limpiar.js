// Vacía por completo la base de datos: borra TODAS las tablas que encuentre,
// no solo las cinco del sistema. Pensado para estrenar una base en la nube que
// traía cosas de otro proyecto.
//
// Uso:
//   npm run db:limpiar           -> solo muestra qué encontró (no borra nada)
//   npm run db:limpiar -- --si   -> borra de verdad
//
// Después hay que ejecutar: npm run db:init
import { query, cerrarPool } from '../src/db.js';

const CONFIRMADO = process.argv.includes('--si');

async function main() {
  const { rows } = await query(
    `SELECT table_name AS t FROM information_schema.tables
      WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
      ORDER BY table_name`);

  const tablas = rows.map(r => r.t ?? r.T);
  const base = (await query(`SELECT DATABASE() AS d`)).rows[0];

  if (!tablas.length) {
    console.log(`La base "${base.d ?? base.D}" no tiene ninguna tabla. No hay nada que borrar.`);
    return;
  }

  console.log(`Base "${base.d ?? base.D}" · ${tablas.length} tabla(s):\n`);
  for (const t of tablas) {
    const { rows: c } = await query(`SELECT COUNT(*) AS n FROM \`${t}\``);
    console.log(`  ${t.padEnd(28)} ${String(c[0].n ?? c[0].N).padStart(8)} fila(s)`);
  }

  if (!CONFIRMADO) {
    console.log('\nNo se borró nada. Para borrarlas de verdad:  npm run db:limpiar -- --si');
    return;
  }

  console.log('\nBorrando…');
  await query('SET FOREIGN_KEY_CHECKS = 0');
  try {
    for (const t of tablas) {
      await query(`DROP TABLE IF EXISTS \`${t}\``);
      console.log(`  borrada: ${t}`);
    }
  } finally {
    await query('SET FOREIGN_KEY_CHECKS = 1');
  }
  console.log('\nBase vacía. Ahora ejecutá:  npm run db:init');
}

main()
  .catch(e => { console.error(e.message); process.exitCode = 1; })
  .finally(() => cerrarPool().catch(() => {}));
