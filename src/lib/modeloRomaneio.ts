import { atualizarEmpresa } from '../services/firestoreService.ts';
import type { Empresa, ModeloRomaneio } from '../types/models.ts';

function storageKey(empresaId: string): string {
  return `stoneeasy_modelo_romaneio_${empresaId}`;
}

export function normalizarModeloRomaneio(valor?: string | null): ModeloRomaneio {
  if (valor === 'modelo_02') return 'modelo_02';
  if (valor === 'modelo_03') return 'modelo_03';
  return 'modelo_01';
}

export function lerPreferenciaModeloRomaneio(
  empresa?: Empresa | null
): ModeloRomaneio {
  if (empresa?.id && typeof window !== 'undefined') {
    try {
      const salvoLocal = localStorage.getItem(storageKey(empresa.id));
      if (
        salvoLocal === 'modelo_01' ||
        salvoLocal === 'modelo_02' ||
        salvoLocal === 'modelo_03'
      ) {
        return salvoLocal;
      }
    } catch {
      // ignora erro de localStorage
    }
  }
  return normalizarModeloRomaneio(empresa?.modeloRomaneio);
}

export async function salvarPreferenciaModeloRomaneio(
  empresaId: string,
  modelo: ModeloRomaneio,
  sincronizarEmpresa: boolean
): Promise<void> {
  if (typeof window !== 'undefined' && empresaId) {
    try {
      localStorage.setItem(storageKey(empresaId), modelo);
    } catch {
      // ignora erro de localStorage
    }
  }
  if (sincronizarEmpresa && empresaId) {
    try {
      await atualizarEmpresa(empresaId, { modeloRomaneio: modelo });
    } catch {
      // mantém salvo localmente mesmo offline
    }
  }
}
