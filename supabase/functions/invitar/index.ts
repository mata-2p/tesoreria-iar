// Función «invitar» de Supabase. Toda la lógica está en invitar.js, que se prueba con Node (tests/invitar.test.mjs).
import { atender } from './invitar.js';

Deno.serve((pedido: Request) => atender(pedido, Deno.env.toObject()));
