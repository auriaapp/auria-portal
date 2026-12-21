// Desenhos dos símbolos das tags do Diário do Projeto: um lugar só para o Diário (diario.html) e a Gestão (auria_gerencia.html).
// id: [nome, traçado SVG 24×24]. O banco guarda só o id em diario_tag_auria.simbolo; vazio = o desenho com o mesmo id da tag, ou o genérico.
window.DIA_SIMB={
 reuniao:['Reunião','<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-4 3-6 6-6s6 2 6 6M16 5a3.2 3.2 0 0 1 0 6M18 14.5c2 .8 3 2.7 3 5.5"/>'],
 visita:['Olho','<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="2.5"/>'],
 pendencia_externa:['Ampulheta','<path d="M6 3h12M6 21h12M7.5 3v3l4.5 6-4.5 6v3M16.5 3v3L12 12l4.5 6v3"/>'],
 diretriz:['Bandeira','<path d="M6 21V4h12l-3 4 3 4H6"/>'],
 reducao_custo:['Cifrão','<path d="M12 3v18M16.5 7.5C15 5 8 5 8 8.5S16.5 12 16.5 15.5 9 19 7.5 16.5"/>'],
 obra:['Capacete','<path d="M2 18h20M5 18v-3a7 7 0 0 1 14 0v3M10 8V5h4v3"/>'],
 verificar:['Interrogação','<path d="M8.5 9a3.5 3.5 0 1 1 7 0c0 2.5-3.5 2.5-3.5 5.5M12 19v.2"/>'],
 atividade:['Lista','<path d="M4 7h1M4 12h1M4 17h1M10 7h10M10 12h10M10 17h10"/>'],
 decisao:['Caminhos','<path d="M12 21v-8L6 7M12 13l6-6M5 11V6h5M14 6h5v5"/>'],
 documento:['Documento','<path d="M6 3h8l4 4v14H6zM14 3v4h4M9 13h6M9 17h6"/>'],
 calendario:['Calendário','<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/>'],
 relogio:['Relógio','<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.5 2"/>'],
 assinatura:['Caneta','<path d="M4 20l1-4L16 5l3 3L8 19zM13.5 7.5l3 3"/>'],
 mensagem:['Mensagem','<path d="M4 5h16v11H11l-4 4v-4H4z"/>'],
 telefone:['Telefone','<path d="M6 3h4l1.5 5-2.500 2a13 13 0 0 0 5 5l2-2.500 5 1.500v4c0 1-1 2-2 2C11 20 4 13 4 5c0-1 1-2 2-2z"/>'],
 caminhao:['Caminhão','<path d="M2 6h12v11H2zM14 10h4l4 4v3h-8"/><circle cx="7" cy="18" r="1.800"/><circle cx="17.500" cy="18" r="1.800"/>'],
 ferramenta:['Ferramenta','<path d="M14 7a4 4 0 0 1 5.500-3.700L17 6l1 2 2 1 1.700-2.500A4 4 0 0 1 16 11L8 20l-3-3 9-8z"/>'],
 escudo:['Escudo','<path d="M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z"/>'],
 ideia:['Lâmpada','<path d="M9 17a6.500 6.500 0 1 1 6 0v1H9zM10 21h4"/>'],
 estrela:['Estrela','<path d="M12 3.500l2.600 5.500 6 .8-4.400 4.200 1.100 6-5.300-2.900L6.700 20l1.100-6L3.400 9.800l6-.8z"/>'],
 predio:['Prédio','<path d="M6 21V4h12v17M3 21h18M10 8h.2M14 8h.2M10 12h.2M14 12h.2M11 21v-4h2v4"/>'],
 _:['Traço','<path d="M7 12h10"/>']
};
