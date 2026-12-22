// `observatory lease-gate` için hafif giriş: yalnız Node yerleşik modülleri gerekir.
import { runLeaseGate } from './lease_gate_cmd.ts';

runLeaseGate(process.argv.slice(3));
