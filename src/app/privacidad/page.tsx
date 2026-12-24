export const metadata = { title: "Privacidad", robots: { index: true, follow: false } };

/** Política de privacidad pública (la pide Google para el acceso a Gmail y Calendar). */
export default function PrivacyPage() {
  return (
    <main className="mx-auto max-w-2xl px-6 py-12 text-sm leading-relaxed">
      <h1 className="mb-1 text-2xl font-semibold">Política de privacidad de Matrix</h1>
      <p className="mb-6 text-muted-foreground">Última actualización: 23 de diciembre de 2026</p>
      <div className="grid gap-4">
        <p>
          Matrix es una aplicación privada de uso personal y profesional de Julio Alfonso Jiménez Salazar (Santo Domingo, República Dominicana). Solo pueden entrar las
          personas autorizadas por su dueño.
        </p>
        <h2 className="text-base font-semibold">Qué datos usa</h2>
        <p>
          Al conectar una cuenta de Google, Matrix accede a Gmail (leer, organizar y enviar correos) y a Google Calendar (ver y crear eventos) únicamente para mostrarlos y
          gestionarlos dentro de la aplicación a petición del propio usuario. También usa el nombre, el correo y la foto del perfil para identificar la cuenta.
        </p>
        <p>
          Si comentas una palabra clave o envías un mensaje a la cuenta de Instagram juliojimenezdev, un asistente automático puede responderte. Matrix guarda tu identificador y
          nombre de usuario de Instagram, el texto del comentario o de los mensajes y los datos que decidas dar (nombre y WhatsApp), solo para responderte y contactarte sobre lo
          que pediste.
        </p>
        <h2 className="text-base font-semibold">Cómo se guardan</h2>
        <p>
          Los tokens de acceso se guardan cifrados (AES-256-GCM) en el servidor de Matrix. Las conversaciones de Instagram se guardan en la base de datos de Matrix hasta que se borran. Los correos y eventos no se copian a una base de datos propia: se consultan a Google
          cuando el usuario los abre. Nada de esto se vende, se comparte con terceros ni se usa para publicidad o para entrenar modelos de IA.
        </p>
        <h2 className="text-base font-semibold">Uso limitado</h2>
        <p>
          El uso y la transferencia de la información recibida de las APIs de Google cumplen la Política de Datos del Usuario de los Servicios de las APIs de Google, incluidos
          los requisitos de uso limitado.
        </p>
        <h2 className="text-base font-semibold">Control y eliminación</h2>
        <p>
          Cada usuario puede desconectar su cuenta en Matrix (Correo › Cuentas) o retirar el acceso en myaccount.google.com/permissions. Al hacerlo, el token se deja de usar y
          se puede borrar a petición.
        </p>
        <p>
          Si hablaste con nosotros por Instagram, puedes escribir «cancelar» para que el asistente deje de responderte. Para borrar tus datos, pídelo por ese mismo chat o al correo
          de abajo indicando tu usuario de Instagram: se elimina toda la conversación.
        </p>
        <h2 className="text-base font-semibold">Contacto</h2>
        <p>jjimenezsalazar27@gmail.com</p>
      </div>
    </main>
  );
}
