export function soDigitos(valor: string): string {
  return valor.replace(/\D/g, '');
}

export function formatarCNPJ(valor: string): string {
  const d = soDigitos(valor).slice(0, 14);
  if (d.length <= 2) return d;
  if (d.length <= 5) return `${d.slice(0, 2)}.${d.slice(2)}`;
  if (d.length <= 8) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5)}`;
  if (d.length <= 12)
    return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8)}`;
  return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`;
}

export function formatarCEP(valor: string): string {
  const d = soDigitos(valor).slice(0, 8);
  if (d.length <= 5) return d;
  return `${d.slice(0, 5)}-${d.slice(5)}`;
}

export function formatarTelefone(valor: string): string {
  const d = soDigitos(valor).slice(0, 11);
  if (!d) return '';
  if (d.length <= 2) return `(${d}`;
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10)
    return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

export interface DadosCnpjBrasilApi {
  cnpj: string;
  razaoSocial: string;
  nomeFantasia: string;
  endereco: string;
  cidade: string;
  uf: string;
  cep: string;
  fone: string;
  email: string;
}

interface BrasilApiResponse {
  razao_social?: string;
  nome_fantasia?: string;
  descricao_tipo_de_logradouro?: string;
  logradouro?: string;
  numero?: string;
  complemento?: string;
  bairro?: string;
  municipio?: string;
  uf?: string;
  cep?: string;
  ddd_telefone_1?: string;
  email?: string;
  message?: string;
}

export async function consultarCnpjBrasilApi(
  cnpjInput: string
): Promise<DadosCnpjBrasilApi> {
  const cnpj = soDigitos(cnpjInput);
  if (cnpj.length !== 14) {
    throw new Error('Informe um CNPJ válido com 14 dígitos.');
  }

  let resp: Response;
  try {
    resp = await fetch(`https://brasilapi.com.br/api/cnpj/v1/${cnpj}`);
  } catch {
    throw new Error(
      'Não foi possível consultar o CNPJ (verifique sua conexão).'
    );
  }

  if (!resp.ok) {
    if (resp.status === 404 || resp.status === 400) {
      throw new Error('CNPJ não encontrado ou inválido.');
    }
    throw new Error('Serviço de consulta de CNPJ indisponível no momento.');
  }

  const data = (await resp.json()) as BrasilApiResponse;

  const logradouroCompleto = [
    data.descricao_tipo_de_logradouro?.trim(),
    data.logradouro?.trim(),
  ]
    .filter(Boolean)
    .join(' ');

  const numero = data.numero?.trim();
  const complemento = data.complemento?.trim();
  const bairro = data.bairro?.trim();

  const partesEndereco: string[] = [];
  if (logradouroCompleto) {
    partesEndereco.push(
      numero ? `${logradouroCompleto}, ${numero}` : logradouroCompleto
    );
  }
  if (complemento) partesEndereco.push(complemento);
  if (bairro) partesEndereco.push(bairro);

  const endereco = partesEndereco.join(' - ');
  const razaoSocial = (data.razao_social || '').trim();
  const nomeFantasia = (data.nome_fantasia || '').trim() || razaoSocial;

  return {
    cnpj,
    razaoSocial,
    nomeFantasia,
    endereco,
    cidade: (data.municipio || '').trim(),
    uf: (data.uf || '').trim().toUpperCase(),
    cep: formatarCEP(data.cep || ''),
    fone: formatarTelefone(data.ddd_telefone_1 || ''),
    email: (data.email || '').trim().toLowerCase(),
  };
}
