import type { LegalField } from "@/db/schema";

/**
 * Plantillas DEMO para empezar. Son una base razonable para República Dominicana, no asesoría legal:
 * conviene que un abogado las revise antes de usarlas con clientes.
 */

const ACCEPTANCE = `## Aceptación electrónica

Las partes acuerdan que este contrato se acepta por medios electrónicos, conforme a la Ley núm. 126-02 sobre Comercio Electrónico, Documentos y Firmas Digitales y su Reglamento de aplicación (Decreto núm. 335-03). **EL CLIENTE** acepta el contrato desde un enlace único enviado a su correo **{{cliente.correo}}**, confirmando un código de un solo uso enviado a ese mismo correo y pulsando «Acepto el contrato». Las partes reconocen ese método como medio de identificación y de manifestación de su consentimiento, con el mismo valor que una firma manuscrita entre ellas.

**EL PROVEEDOR** conserva como prueba de la aceptación la huella SHA-256 del documento aceptado, la fecha y hora, la dirección IP, el dispositivo y el correo verificado, y entrega una copia del documento final a ambas partes.`;

const PARTIES = `De una parte, **{{proveedor.nombre}}**, {{proveedor.documento}}, con domicilio en {{proveedor.direccion}} y correo {{proveedor.correo}}, quien en lo adelante se denominará **EL PROVEEDOR**; y de la otra parte, **{{cliente.nombre}}**, {{cliente.documento}}, con domicilio en {{cliente.direccion}}, representada por **{{representante}}**{{#si cargo}}, en calidad de {{cargo}}{{/si}}, quien en lo adelante se denominará **EL CLIENTE**.`;

export const DEMO_TEMPLATES: { name: string; description: string; body: string; fields: LegalField[] }[] = [
  {
    name: "Contrato de servicios de desarrollo web (DEMO)",
    description: "Desarrollo de una web o sistema a precio cerrado: alcance, pagos, plazos, revisiones, garantía y propiedad del código.",
    fields: [
      { key: "fecha_contrato", label: "Fecha del contrato", type: "date", step: "Partes", required: true, source: "hoy" },
      { key: "ciudad", label: "Ciudad donde se firma", type: "text", step: "Partes", required: true, default: "Santo Domingo, Distrito Nacional" },
      { key: "representante", label: "Quién acepta por el cliente", type: "text", step: "Partes", required: true, source: "cliente.representante", help: "Nombre completo de la persona que acepta el contrato." },
      { key: "cargo", label: "Cargo del representante", type: "text", step: "Partes", help: "Déjalo vacío si el cliente es una persona física." },
      { key: "servicio", label: "Nombre del proyecto", type: "text", step: "Alcance", required: true, source: "proyecto.nombre" },
      { key: "alcance", label: "Qué se entrega", type: "textarea", step: "Alcance", required: true, help: "Un entregable por línea: páginas, módulos, integraciones, panel, etc." },
      { key: "exclusiones", label: "Qué no incluye", type: "textarea", step: "Alcance", help: "Opcional. Un punto por línea." },
      { key: "moneda", label: "Moneda", type: "select", step: "Precio y pagos", required: true, options: ["DOP", "USD"], source: "cliente.moneda", default: "DOP" },
      { key: "precio", label: "Precio total", type: "money", step: "Precio y pagos", required: true },
      { key: "itbis", label: "ITBIS", type: "select", step: "Precio y pagos", required: true, options: ["más el ITBIS (18 %)", "con el ITBIS incluido", "exento de ITBIS"], default: "más el ITBIS (18 %)" },
      { key: "forma_pago", label: "Forma de pago", type: "textarea", step: "Precio y pagos", required: true, default: "50 % al aceptar este contrato\n50 % a la entrega final" },
      { key: "dias_pago", label: "Días para pagar cada factura", type: "number", step: "Precio y pagos", required: true, default: "15" },
      { key: "fecha_inicio", label: "Fecha de inicio", type: "date", step: "Plazos", required: true },
      { key: "plazo", label: "Plazo de entrega", type: "text", step: "Plazos", required: true, default: "ocho (8) semanas", help: "Contado desde el inicio y la entrega de los materiales del cliente." },
      { key: "revisiones", label: "Rondas de revisión incluidas", type: "number", step: "Plazos", required: true, default: "2" },
      { key: "garantia_dias", label: "Días de garantía tras la entrega", type: "number", step: "Garantía y propiedad", required: true, default: "30" },
      { key: "propiedad", label: "Propiedad del código", type: "select", step: "Garantía y propiedad", required: true, options: ["pasa a EL CLIENTE al recibir el pago total", "se queda con EL PROVEEDOR, que otorga a EL CLIENTE una licencia de uso indefinida"], default: "pasa a EL CLIENTE al recibir el pago total" },
      { key: "confidencialidad_anos", label: "Años de confidencialidad", type: "number", step: "Garantía y propiedad", required: true, default: "2" },
      { key: "jurisdiccion", label: "Tribunales competentes", type: "text", step: "Garantía y propiedad", required: true, default: "Distrito Nacional" },
    ],
    body: `# Contrato de servicios de desarrollo web

En {{ciudad}}, a los {{fecha_contrato}}.

${PARTIES}

Las partes han convenido lo siguiente:

## Primero: Objeto

EL PROVEEDOR desarrollará para EL CLIENTE el proyecto **{{servicio}}**{{#si proyecto.dominio}}, que se publicará en {{proyecto.dominio}}{{/si}}, con este alcance:

{{alcance}}

{{#si exclusiones}}No forma parte de este contrato:

{{exclusiones}}

{{/si}}Cualquier trabajo fuera de este alcance se cotizará aparte y solo se hará con la aprobación escrita de EL CLIENTE, por correo o desde Matrix.

## Segundo: Precio y forma de pago

El precio total es de **{{precio}}**, {{itbis}}, pagadero así:

{{forma_pago}}

Cada pago se hará dentro de los {{dias_pago}} días siguientes a la factura correspondiente. Un retraso en los pagos permite a EL PROVEEDOR pausar el trabajo hasta ponerse al día, y los plazos se extienden por el mismo tiempo.

## Tercero: Plazo

El trabajo empieza el {{fecha_inicio}} y se entregará en un plazo de {{plazo}}, siempre que EL CLIENTE entregue a tiempo los textos, imágenes, accesos y aprobaciones que se le pidan. Los retrasos de EL CLIENTE extienden el plazo por el mismo tiempo.

## Cuarto: Revisiones y entrega

Se incluyen {{revisiones}} rondas de revisión sobre lo entregado. EL CLIENTE tendrá cinco (5) días laborables para revisar cada entrega; si no hace observaciones en ese plazo, la entrega se considera aprobada.

## Quinto: Garantía y soporte

EL PROVEEDOR corregirá sin costo los errores de funcionamiento que se reporten dentro de los {{garantia_dias}} días siguientes a la entrega final. No cubre cambios de alcance, contenido nuevo, ni fallas causadas por terceros, por el alojamiento o por cambios hechos por otras personas.

## Sexto: Propiedad intelectual

La propiedad del código y de los diseños hechos para este proyecto {{propiedad}}. EL PROVEEDOR puede seguir usando sus herramientas, librerías y componentes propios o de terceros, y puede mostrar el proyecto en su portafolio salvo que EL CLIENTE lo prohíba por escrito.

## Séptimo: Confidencialidad

Cada parte guardará en reserva la información confidencial de la otra que conozca por este contrato, durante su vigencia y {{confidencialidad_anos}} años después de terminado.

## Octavo: Terminación

Cualquiera de las partes puede terminar este contrato con un aviso escrito de quince (15) días. EL CLIENTE pagará el trabajo hecho hasta la fecha de terminación, y EL PROVEEDOR entregará lo avanzado una vez recibido ese pago.

## Noveno: Responsabilidad

La responsabilidad de EL PROVEEDOR frente a EL CLIENTE por cualquier causa se limita al monto efectivamente pagado bajo este contrato.

${ACCEPTANCE}

## Décimo: Ley y tribunales

Este contrato se rige por las leyes de la República Dominicana. Las partes intentarán resolver cualquier diferencia de buena fe; si no lo logran, se someten a los tribunales del {{jurisdiccion}}.
`,
  },
  {
    name: "Contrato de soporte y mantenimiento mensual (DEMO)",
    description: "Iguala mensual de soporte: servicios incluidos, horas, tiempos de respuesta, cuota, vigencia y preaviso.",
    fields: [
      { key: "fecha_contrato", label: "Fecha del contrato", type: "date", step: "Partes", required: true, source: "hoy" },
      { key: "ciudad", label: "Ciudad donde se firma", type: "text", step: "Partes", required: true, default: "Santo Domingo, Distrito Nacional" },
      { key: "representante", label: "Quién acepta por el cliente", type: "text", step: "Partes", required: true, source: "cliente.representante" },
      { key: "cargo", label: "Cargo del representante", type: "text", step: "Partes" },
      { key: "servicio", label: "Web o sistema que se mantiene", type: "text", step: "Servicio", required: true, source: "proyecto.nombre" },
      { key: "incluye", label: "Servicios incluidos", type: "textarea", step: "Servicio", required: true, default: "Actualizaciones de seguridad y de versiones\nCopias de seguridad y restauración\nCorrección de errores\nCambios menores de contenido\nMonitoreo de disponibilidad" },
      { key: "horas_mes", label: "Horas incluidas al mes", type: "number", step: "Servicio", required: true, default: "10" },
      { key: "respuesta", label: "Tiempo de respuesta", type: "text", step: "Servicio", required: true, default: "veinticuatro (24) horas laborables" },
      { key: "moneda", label: "Moneda", type: "select", step: "Cuota", required: true, options: ["DOP", "USD"], source: "cliente.moneda", default: "DOP" },
      { key: "cuota", label: "Cuota mensual", type: "money", step: "Cuota", required: true },
      { key: "itbis", label: "ITBIS", type: "select", step: "Cuota", required: true, options: ["más el ITBIS (18 %)", "con el ITBIS incluido", "exento de ITBIS"], default: "más el ITBIS (18 %)" },
      { key: "hora_extra", label: "Precio por hora adicional", type: "money", step: "Cuota" },
      { key: "dia_pago", label: "Día del mes en que se factura", type: "number", step: "Cuota", required: true, default: "1" },
      { key: "dias_pago", label: "Días para pagar", type: "number", step: "Cuota", required: true, default: "10" },
      { key: "fecha_inicio", label: "Inicio del servicio", type: "date", step: "Vigencia", required: true },
      { key: "meses", label: "Vigencia (meses)", type: "number", step: "Vigencia", required: true, default: "12" },
      { key: "preaviso", label: "Días de preaviso para terminar", type: "number", step: "Vigencia", required: true, default: "30" },
      { key: "jurisdiccion", label: "Tribunales competentes", type: "text", step: "Vigencia", required: true, default: "Distrito Nacional" },
    ],
    body: `# Contrato de soporte y mantenimiento mensual

En {{ciudad}}, a los {{fecha_contrato}}.

${PARTIES}

Las partes han convenido lo siguiente:

## Primero: Objeto

EL PROVEEDOR dará a EL CLIENTE el servicio de soporte y mantenimiento de **{{servicio}}**{{#si proyecto.dominio}} ({{proyecto.dominio}}){{/si}}, que incluye:

{{incluye}}

## Segundo: Horas y tiempos de respuesta

El servicio incluye hasta {{horas_mes}} horas de trabajo al mes. Las horas que no se usen no se acumulan. EL PROVEEDOR responderá cada solicitud en un plazo de {{respuesta}}. {{#si hora_extra}}Las horas adicionales se facturan a {{hora_extra}} cada una, previa aprobación de EL CLIENTE.{{/si}}

## Tercero: Cuota y pagos

EL CLIENTE pagará una cuota mensual de **{{cuota}}**, {{itbis}}. EL PROVEEDOR facturará el día {{dia_pago}} de cada mes y EL CLIENTE pagará dentro de los {{dias_pago}} días siguientes. Con más de treinta (30) días de atraso, EL PROVEEDOR puede suspender el servicio hasta que se ponga al día.

## Cuarto: Vigencia

Este contrato rige desde el {{fecha_inicio}} por {{meses}} meses y se renueva por períodos iguales, salvo que una de las partes avise por escrito que no desea renovarlo con {{preaviso}} días de anticipación. Cualquiera de las partes puede terminarlo antes con ese mismo preaviso, pagando lo que corresponda hasta la fecha de terminación.

## Quinto: Obligaciones de EL CLIENTE

EL CLIENTE dará los accesos necesarios, avisará a EL PROVEEDOR antes de que otras personas hagan cambios y será responsable de los contenidos que publique.

## Sexto: Confidencialidad y datos

Cada parte guardará en reserva la información confidencial de la otra. EL PROVEEDOR usará los datos a los que tenga acceso solo para dar este servicio.

## Séptimo: Responsabilidad

EL PROVEEDOR no responde por fallas del alojamiento, de servicios de terceros ni por cambios hechos por otras personas. Su responsabilidad se limita al monto de tres (3) cuotas mensuales.

${ACCEPTANCE}

## Octavo: Ley y tribunales

Este contrato se rige por las leyes de la República Dominicana. Las partes intentarán resolver cualquier diferencia de buena fe; si no lo logran, se someten a los tribunales del {{jurisdiccion}}.
`,
  },
];
