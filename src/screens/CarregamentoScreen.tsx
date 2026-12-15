import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Camera,
  Check,
  ClipboardPaste,
  FilePlus2,
  Share2,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import { formatarErroFirestore } from '../lib/erroFirestore.ts';
import { otimizarFotoEstoque } from '../lib/midia.ts';
import {
  analisarTextoCarregamentoWhatsApp,
  linkWhatsAppCarregamento,
  montarMensagemWhatsAppCarregamento,
  tentarCompartilharCarregamentoNativo,
} from '../lib/whatsappCarregamento.ts';
import {
  criarCarregamento,
  excluirCarregamento,
  listarCarregamentos,
  listarClientes,
  listarMateriais,
} from '../services/firestoreService.ts';
import {
  formatarNomeMaterial,
  formatarNomeProprio,
  type Carregamento,
  type Cliente,
  type Material,
  type Usuario,
} from '../types/models.ts';

function hojeISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
    2,
    '0'
  )}-${String(d.getDate()).padStart(2, '0')}`;
}

function agoraHHMM(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(
    d.getMinutes()
  ).padStart(2, '0')}`;
}

function fmtDataBR(iso: string): string {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-');
  if (!y || !m || !d) return iso;
  return `${d}/${m}/${y}`;
}

export function CarregamentoScreen({
  empresaId,
  usuario,
  onGerarPedidoDeCarregamento,
}: {
  empresaId: string;
  usuario: Usuario;
  onGerarPedidoDeCarregamento: (carregamento: Carregamento) => void;
}) {
  const [lista, setLista] = useState<Carregamento[]>([]);
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [materiais, setMateriais] = useState<Material[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');

  // Leitor de mensagem colada do WhatsApp
  const [textoWhats, setTextoWhats] = useState('');
  const [mostrarColar, setMostrarColar] = useState(false);

  // Campos do formulário
  const [data, setData] = useState(hojeISO);
  const [hora, setHora] = useState(agoraHHMM);
  const [clienteNome, setClienteNome] = useState('');
  const [clienteId, setClienteId] = useState('');
  const [mostrarSugestoesCli, setMostrarSugestoesCli] = useState(false);
  const [qtdChapas, setQtdChapas] = useState('1');
  const [material, setMaterial] = useState('');
  const [mostrarSugestoesMat, setMostrarSugestoesMat] = useState(false);
  const [bloco, setBloco] = useState('');
  const [nft, setNft] = useState('');
  const [motorista, setMotorista] = useState('');
  const [placa, setPlaca] = useState('');
  const [observacao, setObservacao] = useState('');
  const [fotoMaterial, setFotoMaterial] = useState('');
  const [fotoPlaca, setFotoPlaca] = useState('');
  const [processandoFoto, setProcessandoFoto] = useState<
    'material' | 'placa' | null
  >(null);

  const [busca, setBusca] = useState('');
  const [linkFallbackWhats, setLinkFallbackWhats] = useState<{
    texto: string;
    url: string;
  } | null>(null);
  const [imagemAmpliada, setImagemAmpliada] = useState<{
    src: string;
    titulo: string;
  } | null>(null);

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro('');
    try {
      const [carregs, clis, mats] = await Promise.all([
        listarCarregamentos(empresaId),
        listarClientes(empresaId),
        listarMateriais(empresaId),
      ]);
      setLista(carregs);
      setClientes(clis);
      setMateriais(mats);
    } catch (err) {
      setErro(
        formatarErroFirestore(err, 'Não foi possível carregar os registros.')
      );
    } finally {
      setCarregando(false);
    }
  }, [empresaId]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  const sugestoesClientes = useMemo(() => {
    const t = clienteNome.trim().toLowerCase();
    if (!t) return clientes.slice(0, 6);
    return clientes
      .filter((c) => c.nome.toLowerCase().includes(t))
      .slice(0, 6);
  }, [clientes, clienteNome]);

  const sugestoesMateriais = useMemo(() => {
    const t = material.trim().toLowerCase();
    if (!t) return materiais.slice(0, 6);
    return materiais
      .filter((m) => m.nome.toLowerCase().includes(t))
      .slice(0, 6);
  }, [materiais, material]);

  const handleExtrairWhatsApp = () => {
    setErro('');
    setAviso('');
    const dados = analisarTextoCarregamentoWhatsApp(textoWhats);
    if (!dados.clienteNome && !dados.material && !dados.qtdChapas) {
      setErro(
        'Não foi possível identificar cliente ou material nesse texto. Confira o formato ou preencha os campos abaixo.'
      );
      return;
    }
    if (dados.clienteNome) {
      setClienteNome(dados.clienteNome);
      const matchCli = clientes.find(
        (c) => c.nome.toLowerCase() === dados.clienteNome.toLowerCase()
      );
      setClienteId(matchCli?.id || '');
    }
    if (dados.qtdChapas) setQtdChapas(String(dados.qtdChapas));
    if (dados.material) setMaterial(dados.material);
    if (dados.bloco) setBloco(dados.bloco);
    if (dados.nft) setNft(dados.nft);
    if (dados.placa) setPlaca(dados.placa);
    if (dados.motorista) setMotorista(dados.motorista);
    setAviso(
      'Dados extraídos da mensagem! Anexe as fotos (se desejar) e clique em Salvar carregamento.'
    );
    setMostrarColar(false);
  };

  const handleFoto = async (
    alvo: 'material' | 'placa',
    file: File | undefined
  ) => {
    if (!file) return;
    setErro('');
    setProcessandoFoto(alvo);
    try {
      const otimizada = await otimizarFotoEstoque(file, 220_000);
      if (alvo === 'material') setFotoMaterial(otimizada);
      else setFotoPlaca(otimizada);
    } catch (err) {
      setErro(
        err instanceof Error
          ? err.message
          : 'Não foi possível processar a imagem.'
      );
    } finally {
      setProcessandoFoto(null);
    }
  };

  const limparFormulario = () => {
    setData(hojeISO());
    setHora(agoraHHMM());
    setClienteNome('');
    setClienteId('');
    setQtdChapas('1');
    setMaterial('');
    setBloco('');
    setNft('');
    setMotorista('');
    setPlaca('');
    setObservacao('');
    setFotoMaterial('');
    setFotoPlaca('');
    setTextoWhats('');
  };

  const enviarParaWhatsApp = async (registro: Carregamento) => {
    const res = await tentarCompartilharCarregamentoNativo(registro);
    if (res === 'compartilhado') {
      setAviso('Compartilhamento aberto com texto e fotos!');
      setLinkFallbackWhats(null);
      return;
    }
    if (res === 'cancelado') return;

    const texto = montarMensagemWhatsAppCarregamento(registro);
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(texto).catch(() => undefined);
    }
    setLinkFallbackWhats({
      texto,
      url: linkWhatsAppCarregamento(texto),
    });
  };

  const salvarRegistro = async (
    e: FormEvent,
    enviarWhatsDepois: boolean = false
  ) => {
    e.preventDefault();
    setErro('');
    setAviso('');
    setLinkFallbackWhats(null);

    const cliLimpo = formatarNomeProprio(clienteNome);
    const matLimpo = formatarNomeMaterial(material);
    const qtdNum = Math.max(1, Math.round(Number(qtdChapas) || 0));

    if (!cliLimpo) {
      setErro('Informe o nome do cliente.');
      return;
    }
    if (!matLimpo) {
      setErro('Informe o material carregado.');
      return;
    }

    setSalvando(true);
    try {
      const salvo = await criarCarregamento(empresaId, {
        data: data || hojeISO(),
        hora: hora || agoraHHMM(),
        clienteNome: cliLimpo,
        ...(clienteId ? { clienteId } : {}),
        material: matLimpo,
        qtdChapas: qtdNum,
        ...(bloco.trim() ? { bloco: bloco.trim().toUpperCase() } : {}),
        ...(nft.trim() ? { nft: nft.trim().toUpperCase() } : {}),
        ...(motorista.trim()
          ? { motorista: formatarNomeProprio(motorista) }
          : {}),
        ...(placa.trim() ? { placa: placa.trim().toUpperCase() } : {}),
        ...(observacao.trim() ? { observacao: observacao.trim() } : {}),
        ...(fotoMaterial ? { fotoMaterial } : {}),
        ...(fotoPlaca ? { fotoPlaca } : {}),
        criadoPorUid: usuario.uid,
        criadoPorNome: usuario.nome,
        criadoEm: new Date().toISOString(),
      });

      setLista((prev) => [salvo, ...prev]);
      limparFormulario();
      setAviso('Carregamento salvo com sucesso!');

      if (enviarWhatsDepois) {
        await enviarParaWhatsApp(salvo);
      }
    } catch (err) {
      setErro(
        formatarErroFirestore(err, 'Não foi possível salvar o carregamento.')
      );
    } finally {
      setSalvando(false);
    }
  };

  const handleExcluir = async (item: Carregamento) => {
    setErro('');
    try {
      await excluirCarregamento(empresaId, item.id);
      setLista((prev) => prev.filter((c) => c.id !== item.id));
    } catch (err) {
      setErro(
        formatarErroFirestore(err, 'Não foi possível excluir o carregamento.')
      );
    }
  };

  const listaFiltrada = useMemo(() => {
    const t = busca.trim().toLowerCase();
    if (!t) return lista;
    return lista.filter(
      (c) =>
        c.clienteNome.toLowerCase().includes(t) ||
        c.material.toLowerCase().includes(t) ||
        (c.bloco || '').toLowerCase().includes(t) ||
        (c.nft || '').toLowerCase().includes(t) ||
        (c.placa || '').toLowerCase().includes(t)
    );
  }, [lista, busca]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Carregamento</h1>
          <p className="text-sm text-slate-500">
            Registre chapas carregadas com foto do material e foto da placa e
            envie direto para o grupo do WhatsApp
          </p>
        </div>

        <button
          type="button"
          onClick={() => setMostrarColar((v) => !v)}
          className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <ClipboardPaste className="h-4 w-4 text-[#1E7B4A]" />
          {mostrarColar ? 'Fechar leitor do WhatsApp' : 'Colar texto do WhatsApp'}
        </button>
      </div>

      {erro && (
        <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {erro}
        </p>
      )}
      {aviso && (
        <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          {aviso}
        </p>
      )}

      {linkFallbackWhats && (
        <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-4 space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-sm font-semibold text-emerald-950">
                Mensagem copiada! Envie no grupo do WhatsApp:
              </p>
              <p className="text-xs text-emerald-800">
                Em computadores sem compartilhamento direto de fotos, o texto
                já foi copiado e você pode abrir o WhatsApp abaixo. No celular,
                o botão já envia texto e fotos juntos.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setLinkFallbackWhats(null)}
              className="rounded p-1 text-emerald-800 hover:bg-emerald-100"
              aria-label="Fechar aviso"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <pre className="whitespace-pre-wrap rounded-lg border border-emerald-200 bg-white p-3 text-xs text-slate-800 font-sans">
            {linkFallbackWhats.texto}
          </pre>
          <a
            href={linkFallbackWhats.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[38px] items-center gap-2 rounded-lg bg-[#1E7B4A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#17633b]"
          >
            <Share2 className="h-3.5 w-3.5" />
            Abrir no WhatsApp Web
          </a>
        </div>
      )}

      {mostrarColar && (
        <section className="rounded-xl border border-[#1E7B4A]/30 bg-[#1E7B4A]/5 p-5 space-y-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              Importar mensagem do grupo do WhatsApp
            </h2>
            <p className="text-xs text-slate-600">
              Cole a mensagem enviada no grupo (ex.:{' '}
              <span className="italic">
                "carregamento hoje, cliente: joao, 03 chapas de verde guatemala"
              </span>
              ) para preencher os campos automaticamente.
            </p>
          </div>
          <textarea
            rows={3}
            value={textoWhats}
            onChange={(e) => setTextoWhats(e.target.value)}
            placeholder="Cole aqui a mensagem do WhatsApp..."
            className="w-full rounded-lg border border-slate-300 bg-white p-3 text-sm focus:border-[#1E7B4A] focus:outline-none"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setMostrarColar(false)}
              className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleExtrairWhatsApp}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#1E7B4A] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#17633b]"
            >
              <Check className="h-3.5 w-3.5" />
              Extrair dados
            </button>
          </div>
        </section>
      )}

      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="mb-4 flex items-center gap-2">
          <Truck className="h-5 w-5 text-[#1E7B4A]" />
          <h2 className="text-base font-semibold text-slate-900">
            Novo registro de carregamento
          </h2>
        </div>

        <form onSubmit={(e) => void salvarRegistro(e, false)} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
            <div>
              <label className="block text-xs font-medium text-slate-600">
                Data
              </label>
              <input
                type="date"
                value={data}
                onChange={(e) => setData(e.target.value)}
                className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#1E7B4A] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600">
                Hora
              </label>
              <input
                type="time"
                value={hora}
                onChange={(e) => setHora(e.target.value)}
                className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#1E7B4A] focus:outline-none"
              />
            </div>

            <div className="relative sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600">
                Cliente *
              </label>
              <input
                type="text"
                autoCapitalize="words"
                value={clienteNome}
                onFocus={() => setMostrarSugestoesCli(true)}
                onBlur={() => {
                  setTimeout(() => setMostrarSugestoesCli(false), 160);
                  setClienteNome((v) => formatarNomeProprio(v));
                }}
                onChange={(e) => {
                  setClienteNome(e.target.value);
                  setClienteId('');
                  setMostrarSugestoesCli(true);
                }}
                placeholder="Nome do cliente"
                className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#1E7B4A] focus:outline-none"
              />
              {mostrarSugestoesCli && sugestoesClientes.length > 0 && (
                <div className="absolute z-20 mt-1 max-h-48 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg">
                  {sugestoesClientes.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onMouseDown={() => {
                        setClienteNome(c.nome);
                        setClienteId(c.id);
                        setMostrarSugestoesCli(false);
                      }}
                      className="block w-full px-3 py-2 text-left text-sm hover:bg-slate-50"
                    >
                      {c.nome}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
            <div>
              <label className="block text-xs font-medium text-slate-600">
                Qtd chapas *
              </label>
              <input
                type="number"
                min="1"
                step="1"
                value={qtdChapas}
                onChange={(e) => setQtdChapas(e.target.value)}
                className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-right font-mono tabular-nums focus:border-[#1E7B4A] focus:outline-none"
              />
            </div>

            <div className="relative sm:col-span-3">
              <label className="block text-xs font-medium text-slate-600">
                Material *
              </label>
              <input
                type="text"
                value={material}
                onFocus={() => setMostrarSugestoesMat(true)}
                onBlur={() => {
                  setTimeout(() => setMostrarSugestoesMat(false), 160);
                  setMaterial((v) => formatarNomeMaterial(v));
                }}
                onChange={(e) => {
                  setMaterial(e.target.value);
                  setMostrarSugestoesMat(true);
                }}
                placeholder="Ex.: Verde Guatemala"
                className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#1E7B4A] focus:outline-none"
              />
              {mostrarSugestoesMat && sugestoesMateriais.length > 0 && (
                <div className="absolute z-20 mt-1 max-h-48 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg">
                  {sugestoesMateriais.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onMouseDown={() => {
                        setMaterial(formatarNomeMaterial(m.nome));
                        setMostrarSugestoesMat(false);
                      }}
                      className="block w-full px-3 py-2 text-left text-sm hover:bg-slate-50"
                    >
                      {formatarNomeMaterial(m.nome)}{' '}
                      <span className="text-xs text-slate-400">· {m.tipo}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div>
              <label className="block text-xs font-medium text-slate-600">
                Bloco (opcional)
              </label>
              <input
                type="text"
                value={bloco}
                onChange={(e) => setBloco(e.target.value)}
                placeholder="Ex.: B-1042"
                className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm uppercase focus:border-[#1E7B4A] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600">
                NFT (opcional)
              </label>
              <input
                type="text"
                value={nft}
                onChange={(e) => setNft(e.target.value)}
                placeholder="Nº NFT"
                className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm uppercase focus:border-[#1E7B4A] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600">
                Motorista
              </label>
              <input
                type="text"
                autoCapitalize="words"
                value={motorista}
                onBlur={() => setMotorista((v) => formatarNomeProprio(v))}
                onChange={(e) => setMotorista(e.target.value)}
                placeholder="Nome do motorista"
                className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-base sm:text-sm focus:border-[#1E7B4A] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600">
                Placa do caminhão
              </label>
              <input
                type="text"
                value={placa}
                onChange={(e) => setPlaca(e.target.value.toUpperCase())}
                placeholder="ABC-1D23"
                className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-mono uppercase focus:border-[#1E7B4A] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50/70 p-4">
              <p className="text-xs font-semibold text-slate-700">
                Foto do material carregado no caminhão
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-3">
                <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                  <Camera className="h-4 w-4 text-[#1E7B4A]" />
                  {processandoFoto === 'material'
                    ? 'Processando...'
                    : fotoMaterial
                      ? 'Trocar foto'
                      : 'Tirar / escolher foto'}
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    className="hidden"
                    onChange={(e) => {
                      void handleFoto('material', e.target.files?.[0]);
                      e.target.value = '';
                    }}
                  />
                </label>
                {fotoMaterial && (
                  <div className="flex items-center gap-2">
                    <img
                      src={fotoMaterial}
                      alt="Material carregado"
                      className="h-14 w-20 rounded border border-slate-200 object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => setFotoMaterial('')}
                      className="text-xs font-medium text-red-700 hover:underline"
                    >
                      Remover
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50/70 p-4">
              <p className="text-xs font-semibold text-slate-700">
                Foto da placa do caminhão
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-3">
                <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                  <Camera className="h-4 w-4 text-[#1E7B4A]" />
                  {processandoFoto === 'placa'
                    ? 'Processando...'
                    : fotoPlaca
                      ? 'Trocar foto'
                      : 'Tirar / escolher foto'}
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    className="hidden"
                    onChange={(e) => {
                      void handleFoto('placa', e.target.files?.[0]);
                      e.target.value = '';
                    }}
                  />
                </label>
                {fotoPlaca && (
                  <div className="flex items-center gap-2">
                    <img
                      src={fotoPlaca}
                      alt="Placa do caminhão"
                      className="h-14 w-20 rounded border border-slate-200 object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => setFotoPlaca('')}
                      className="text-xs font-medium text-red-700 hover:underline"
                    >
                      Remover
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600">
              Observação (opcional)
            </label>
            <input
              type="text"
              value={observacao}
              onChange={(e) => setObservacao(e.target.value)}
              placeholder="Cavalete, amarração, observação da carga..."
              className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#1E7B4A] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap justify-end gap-2 pt-1">
            <button
              type="submit"
              disabled={salvando || processandoFoto !== null}
              className="min-h-[42px] rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60"
            >
              {salvando ? 'Salvando...' : 'Salvar carregamento'}
            </button>
            <button
              type="button"
              disabled={salvando || processandoFoto !== null}
              onClick={(e) => void salvarRegistro(e, true)}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#1E7B4A] px-4 py-2 text-sm font-semibold text-white hover:bg-[#17633b] disabled:opacity-60"
            >
              <Share2 className="h-4 w-4" />
              Salvar e enviar no WhatsApp
            </button>
          </div>
        </form>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-slate-200 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <h2 className="text-base font-semibold text-slate-900">
            Histórico de carregamentos ({listaFiltrada.length})
          </h2>
          <input
            type="search"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar cliente, material, bloco ou placa..."
            className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#1E7B4A] focus:outline-none sm:w-80"
          />
        </div>

        {carregando ? (
          <p className="p-4 text-sm text-slate-500 sm:px-6">Carregando...</p>
        ) : listaFiltrada.length === 0 ? (
          <p className="p-6 text-center text-sm text-slate-500">
            Nenhum carregamento registrado ainda.
          </p>
        ) : (
          <div className="divide-y divide-slate-200">
            {listaFiltrada.map((c) => {
              const podeExcluir =
                usuario.perfil === 'dono' || c.criadoPorUid === usuario.uid;
              return (
                <div
                  key={c.id}
                  className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-6"
                >
                  <div className="flex items-start gap-3">
                    <div className="flex gap-2 shrink-0">
                      {c.fotoMaterial && (
                        <button
                          type="button"
                          onClick={() =>
                            setImagemAmpliada({
                              src: c.fotoMaterial!,
                              titulo: `${c.clienteNome} — Material carregado`,
                            })
                          }
                          className="overflow-hidden rounded-lg border border-slate-200 hover:opacity-90"
                        >
                          <img
                            src={c.fotoMaterial}
                            alt="Material"
                            className="h-16 w-20 object-cover"
                          />
                        </button>
                      )}
                      {c.fotoPlaca && (
                        <button
                          type="button"
                          onClick={() =>
                            setImagemAmpliada({
                              src: c.fotoPlaca!,
                              titulo: `${c.clienteNome} — Placa ${c.placa || ''}`,
                            })
                          }
                          className="overflow-hidden rounded-lg border border-slate-200 hover:opacity-90"
                        >
                          <img
                            src={c.fotoPlaca}
                            alt="Placa"
                            className="h-16 w-20 object-cover"
                          />
                        </button>
                      )}
                    </div>

                    <div className="min-w-0 space-y-1">
                      <p className="text-sm font-bold text-slate-900">
                        {c.clienteNome}
                      </p>
                      <p className="text-sm font-medium text-[#1E7B4A]">
                        {String(c.qtdChapas).padStart(2, '0')}{' '}
                        {c.qtdChapas === 1 ? 'chapa' : 'chapas'} de {c.material}
                      </p>
                      <p className="text-xs text-slate-500">
                        {fmtDataBR(c.data)} às {c.hora}
                        {c.bloco ? ` · Bloco ${c.bloco}` : ''}
                        {c.nft ? ` · NFT ${c.nft}` : ''}
                        {c.placa ? ` · Placa ${c.placa}` : ''}
                        {c.motorista ? ` · Mot.: ${c.motorista}` : ''}
                      </p>
                      {c.observacao && (
                        <p className="text-xs text-slate-600">{c.observacao}</p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void enviarParaWhatsApp(c)}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#1E7B4A]/40 bg-[#1E7B4A]/5 px-3 py-1.5 text-xs font-semibold text-[#1E7B4A] hover:bg-[#1E7B4A]/10"
                    >
                      <Share2 className="h-3.5 w-3.5" />
                      WhatsApp
                    </button>
                    <button
                      type="button"
                      onClick={() => onGerarPedidoDeCarregamento(c)}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <FilePlus2 className="h-3.5 w-3.5" />
                      Gerar pedido
                    </button>
                    {podeExcluir && (
                      <button
                        type="button"
                        onClick={() => void handleExcluir(c)}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50"
                        title="Excluir carregamento"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {imagemAmpliada && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setImagemAmpliada(null)}
        >
          <div
            className="relative max-h-[90vh] max-w-3xl overflow-hidden rounded-xl bg-white p-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-2 flex items-center justify-between gap-4">
              <p className="text-sm font-semibold text-slate-900">
                {imagemAmpliada.titulo}
              </p>
              <button
                type="button"
                onClick={() => setImagemAmpliada(null)}
                className="rounded-lg p-1 text-slate-600 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <img
              src={imagemAmpliada.src}
              alt={imagemAmpliada.titulo}
              className="max-h-[78vh] w-auto rounded-lg object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
}
