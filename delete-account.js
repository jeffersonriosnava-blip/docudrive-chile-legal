import { config } from './supabase-config.js';

const form = document.getElementById('delete-form');
const email = document.getElementById('email');
const password = document.getElementById('password');
const confirmation = document.getElementById('confirmation');
const showPassword = document.getElementById('show-password');
const button = document.getElementById('delete-button');
const result = document.getElementById('result');

let busy = false;
let completed = false;

function updateButton() {
  button.disabled =
    busy ||
    completed ||
    !email.validity.valid ||
    !email.value.trim() ||
    !password.value ||
    confirmation.value !== 'ELIMINAR';
}

function message(text, type = '') {
  result.textContent = text;
  result.className = type;
}

form.addEventListener('input', updateButton);

showPassword.addEventListener('change', () => {
  password.type = showPassword.checked
    ? 'text'
    : 'password';
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();

  if (busy || completed || button.disabled) return;

  if (!window.confirm(
    '¿Confirmas la eliminación definitiva de tu cuenta?'
  )) return;

  busy = true;
  updateButton();

  const accountEmail = email.value.trim();
  const accountPassword = password.value;

  let token = null;
  let deletionStarted = false;

  for (const field of form.querySelectorAll('input')) {
    field.disabled = true;
  }

  try {
    message('Verificando identidad...');

    const login = await fetch(
      `${config.url}/auth/v1/token?grant_type=password`,
      {
        method: 'POST',
        cache: 'no-store',
        headers: {
          apikey: config.publishableKey,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          email: accountEmail,
          password: accountPassword
        })
      }
    );

    const session = await login.json();

    if (login.status === 429) {
      throw new Error(
        'Demasiados intentos. Intenta nuevamente más tarde.'
      );
    }

    if (!login.ok || !session.access_token) {
      throw new Error(
        'No se pudo iniciar sesión. Verifica tus datos.'
      );
    }

    token = session.access_token;

    message('Eliminando cuenta y documentos...');
    deletionStarted = true;

    const response = await fetch(
      `${config.url}/functions/v1/delete-account`,
      {
        method: 'POST',
        cache: 'no-store',
        headers: {
          apikey: config.publishableKey,
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          password: accountPassword,
          confirmation: 'ELIMINAR'
        })
      }
    );

    const data = await response.json();

    if (
      !response.ok ||
      data.success !== true ||
      data.deleted !== true ||
      data.dryRun === true ||
      data.result !== 'ACCOUNT_DELETION_COMPLETED'
    ) {
      throw new Error(
        'No se pudo confirmar la eliminación. ' +
        'Intenta más tarde o contacta con soporte.'
      );
    }

    completed = true;
    form.reset();

    message(
      'Tu cuenta ha sido eliminada correctamente.',
      'success'
    );

  } catch (error) {
    message(
      deletionStarted
        ? 'No se pudo confirmar la eliminación. ' +
          'Contacta con soporte si el problema continúa.'
        : 'No se pudo verificar tu identidad. ' +
          'Revisa tus datos o intenta más tarde.',
      'error'
    );
  } finally {
    password.value = '';
    password.type = 'password';
    showPassword.checked = false;

    if (token && !completed) {
      try {
        await fetch(
          `${config.url}/auth/v1/logout?scope=local`,
          {
            method: 'POST',
            headers: {
              apikey: config.publishableKey,
              Authorization: `Bearer ${token}`
            }
          }
        );
      } catch {
        // No guardar ni reutilizar la sesión.
      }
    }

    token = null;
    busy = false;

    for (const field of form.querySelectorAll('input')) {
      field.disabled = completed;
    }

    updateButton();
  }
});

updateButton();
