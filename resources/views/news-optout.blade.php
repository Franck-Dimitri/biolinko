<!DOCTYPE html>
<html lang="fr">
<head>
    <meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex, nofollow">
    <title>E-mails Biolinko</title>
</head>
<body style="margin: 0; min-height: 100vh; display: flex; align-items: center; justify-content: center; background: #FAFAF8; color: #141412; font-family: -apple-system, 'Segoe UI', Roboto, Arial, sans-serif;">
    <main style="max-width: 360px; padding: 24px; text-align: center;">
        @if ($done)
            <h1 style="font-size: 22px; font-weight: 600;">C’est noté</h1>
            <p style="color: #5F5E58; line-height: 1.5;">Vous ne recevrez plus de nouveautés, de conseils ni d’offres par e-mail. Les messages importants sur votre compte continuent.</p>
        @else
            <h1 style="font-size: 22px; font-weight: 600;">Ne plus recevoir nos nouveautés ?</h1>
            <form method="post" action="{{ $action }}">
                <button style="margin-top: 12px; height: 48px; padding: 0 28px; border: 0; border-radius: 999px; background: #FFCC00; font-size: 15px; font-weight: 600; cursor: pointer;">Me désabonner</button>
            </form>
        @endif
    </main>
</body>
</html>
