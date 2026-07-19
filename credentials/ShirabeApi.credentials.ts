import type {
	IAuthenticateGeneric,
	Icon,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';

export class ShirabeApi implements ICredentialType {
	name = 'shirabeApi';

	displayName = 'Shirabe API';

	icon: Icon = {
		light: 'file:../nodes/Shirabe/shirabe.svg',
		dark: 'file:../nodes/Shirabe/shirabe.dark.svg',
	};

	documentationUrl = 'https://shirabe.dev/pricing';

	properties: INodeProperties[] = [
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			default: '',
			description:
				'Shirabe API key. Per-API keys and Hub license keys (shrb_lic_...) are both accepted. Most endpoints also work without a key on the free anonymous tier.',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				'X-API-Key': '={{$credentials.apiKey}}',
			},
		},
	};

	test: ICredentialTestRequest = {
		request: {
			baseURL: 'https://shirabe.dev',
			url: '/api/v1/calendar/2026-01-01',
			method: 'GET',
		},
	};
}
