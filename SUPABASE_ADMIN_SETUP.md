# Configuración del panel de administración SPORT LAB

El panel docente usa una Supabase Edge Function. La clave `service_role` permanece en el servidor de Supabase y nunca se incluye en `index.html`.

## 1. Crear la cuenta administradora

1. Abre SPORT LAB y crea una cuenta normal con un alias reservado para el docente (uno que no se entregue al alumnado).
2. Cierra sesión y comprueba que puedes volver a entrar con ese alias.
3. No compartas esa cuenta con los estudiantes.

## 2. Desplegar la función

Desde una copia local del repositorio, con Supabase CLI instalado:

```bash
supabase login
supabase link --project-ref qxoqygypmnrbzakpiylq
supabase functions deploy admin-panel
```

La función está en `supabase/functions/admin-panel/index.ts`. Supabase proporciona en el entorno de Edge Functions las variables `SUPABASE_URL`, `SUPABASE_ANON_KEY` y `SUPABASE_SERVICE_ROLE_KEY`.

## 3. Autorizar al docente

En Supabase Dashboard, abre **Edge Functions → Secrets** y añade:

- Nombre: `SPORTLAB_ADMIN_ALIASES`
- Valor: el alias reservado para el docente, escrito exactamente y sin espacios. Para más de un administrador, separa los alias con comas.

También se puede configurar con CLI:

```bash
supabase secrets set SPORTLAB_ADMIN_ALIASES="ALIAS_DOCENTE" --project-ref qxoqygypmnrbzakpiylq
```

No añadas la clave `service_role` a GitHub ni a la web. Supabase la inyecta en la función.

## 4. Comprobación

1. Entra en SPORT LAB con el alias autorizado.
2. Debe aparecer **ADMINISTRACIÓN** en la navegación.
3. Comprueba que aparecen las cuentas de alumnado.
4. Prueba el restablecimiento con una cuenta de prueba. La contraseña nueva aparece una sola vez; cópiala y entrégasela al alumno.

Las cuentas no autorizadas no pueden listar estudiantes ni cambiar contraseñas aunque intenten llamar directamente a la función. El panel nunca consulta ni muestra las contraseñas actuales: solo puede sustituirlas por una nueva generada aleatoriamente.
