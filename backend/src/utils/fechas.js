// Fecha de hoy en Honduras (AAAA-MM-DD). El servidor y la base usan UTC, que desde
// las 6 p. m. de Honduras ya marca el día siguiente.
export const fechaHonduras = (momento = new Date()) =>
  momento.toLocaleDateString('sv-SE', { timeZone: 'America/Tegucigalpa' })
