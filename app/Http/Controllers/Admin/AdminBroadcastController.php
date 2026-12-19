<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Jobs\SendBroadcastMail;
use App\Mail\BroadcastMail;
use App\Models\Broadcast;
use App\Models\PushSubscription;
use App\Support\MessageTemplates;
use App\Support\Push;
use App\Support\SellerSegments;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Mail;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

/** Messages aux vendeurs : notification du téléphone et e-mail, à tous ou à une sélection. */
class AdminBroadcastController extends Controller
{
    public function index(): Response
    {
        $devices = PushSubscription::distinct()->pluck('user_id')->flip();
        $options = fn (array $list) => collect($list)->map(fn ($v, $k) => ['key' => $k, 'label' => $v['label'], 'news' => $v['news'] ?? null])->values();

        $sellers = Broadcast::audience()->with('store')->orderBy('name')->get();
        $segments = SellerSegments::for($sellers);

        return Inertia::render('Admin/Messages/Index', [
            'templates' => MessageTemplates::all(),
            'segments' => SellerSegments::LABELS,
            'blank' => MessageTemplates::BLANK,
            'kinds' => $options(Broadcast::KINDS),
            'pages' => $options(Broadcast::PAGES),
            'sellers' => $sellers->map(fn ($u) => [
                'id' => $u->id, 'name' => $u->name, 'email' => $u->email, 'store' => $u->store?->name, 'plan' => $u->effectivePlan(),
                'push' => $devices->has($u->id), 'mail' => Broadcast::canMail($u, false), 'news' => Broadcast::canMail($u, true),
                'segments' => $segments[$u->id],
            ]),
            'history' => Broadcast::latest()->paginate(10),
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $data = $this->validated($request) + $request->validate([
            'to_all' => ['required', 'boolean'],
            'users' => ['exclude_if:to_all,true', 'required', 'array', 'min:1'],
            'users.*' => ['integer'],
        ], ['users.required' => 'Choisissez au moins un vendeur.']);

        $news = Broadcast::KINDS[$data['kind']]['news'];
        $users = Broadcast::audience()->when(! $data['to_all'], fn ($q) => $q->whereKey($data['users']))->get();
        $push = $data['push'] ? $users : collect(); // onglet « Notifications », et téléphone pour ceux qui l'ont activé
        $mail = $data['mail'] ? $users->filter(fn ($u) => Broadcast::canMail($u, $news)) : collect();
        if ($push->isEmpty() && $mail->isEmpty()) {
            return back()->withErrors(['limite' => 'Aucun de ces vendeurs n’est joignable ainsi.']);
        }

        $broadcast = Broadcast::create([
            'admin_id' => $request->user()->id, 'kind' => $data['kind'], 'title' => $data['title'], 'body' => $data['body'], 'page' => $data['page'],
            'to_all' => $data['to_all'], 'recipients' => $push->merge($mail)->unique('id')->count(), 'push_total' => $push->count(), 'mail_total' => $mail->count(),
        ]);
        foreach ($push as $user) {
            Push::to($user, $broadcast->title, $broadcast->body, $broadcast->path(), 'message-'.$broadcast->id);
        }
        // Espacés : le serveur d'e-mail refuse les envois en rafale
        foreach ($mail->values() as $i => $user) {
            SendBroadcastMail::dispatch($broadcast->id, $user->id)->delay(now()->addSeconds($i * 2));
        }

        return back()->with('success', 'Envoi lancé : '.$broadcast->recipients.' vendeur'.($broadcast->recipients > 1 ? 's' : '').'.');
    }

    /** Essai : le message part seulement à l'adresse de l'administrateur connecté. */
    public function test(Request $request): RedirectResponse
    {
        $data = $this->validated($request);
        $broadcast = new Broadcast(collect($data)->only(['kind', 'title', 'body', 'page'])->all());
        try {
            Mail::to($request->user()->email)->send(new BroadcastMail($broadcast, $request->user()));
        } catch (\Throwable $e) {
            report($e);

            return back()->withErrors(['limite' => 'L’e-mail d’essai n’est pas parti.']);
        }

        return back()->with('success', 'E-mail d’essai envoyé à votre adresse.');
    }

    private function validated(Request $request): array
    {
        return $request->validate([
            'kind' => ['required', Rule::in(array_keys(Broadcast::KINDS))],
            'page' => ['required', Rule::in(array_keys(Broadcast::PAGES))],
            'title' => ['required', 'string', 'max:60'],
            // Une notification est coupée par le téléphone au-delà de deux ou trois lignes
            'body' => ['required', 'string', 'not_regex:/'.preg_quote(MessageTemplates::BLANK, '/').'/u', $request->boolean('push') ? 'max:180' : 'max:3000'],
            'push' => ['required', 'boolean'],
            'mail' => ['required', 'boolean', Rule::when(! $request->boolean('push'), 'accepted')],
        ], [
            'title.required' => 'Écrivez un titre.', 'body.required' => 'Écrivez le message.',
            'body.not_regex' => 'Remplacez le passage entre crochets.',
            'body.max' => 'Message trop long : :max caractères au plus.', 'mail.accepted' => 'Choisissez notification ou e-mail.',
        ]);
    }
}
