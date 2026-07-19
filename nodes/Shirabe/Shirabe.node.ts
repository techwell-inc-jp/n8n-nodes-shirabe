import type {
	IDataObject,
	IExecuteFunctions,
	IHttpRequestOptions,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
} from 'n8n-workflow';
import { NodeApiError, NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';

const BASE_URL = 'https://shirabe.dev';

/** Enrich components accepted by POST /api/v1/enrich. */
const ENRICH_FIELDS = ['address', 'calendar', 'corporation', 'name'] as const;

export class Shirabe implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Shirabe',
		name: 'shirabe',
		icon: { light: 'file:shirabe.svg', dark: 'file:shirabe.dark.svg' },
		group: ['transform'],
		version: 1,
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description:
			'Deterministic Japan-specific data from shirabe.dev: address normalization, name reading, corporate number lookup, and Japanese calendar',
		defaults: {
			name: 'Shirabe',
		},
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		usableAsTool: true,
		credentials: [
			{
				name: 'shirabeApi',
				required: true,
				displayOptions: {
					show: {
						authentication: ['apiKey'],
					},
				},
			},
		],
		properties: [
			{
				displayName: 'Authentication',
				name: 'authentication',
				type: 'options',
				noDataExpression: true,
				options: [
					{
						name: 'API Key',
						value: 'apiKey',
					},
					{
						name: 'None (Free Anonymous Tier)',
						value: 'none',
					},
				],
				default: 'none',
			},
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{
						name: 'Address',
						value: 'address',
					},
					{
						name: 'Calendar',
						value: 'calendar',
					},
					{
						name: 'Corporation',
						value: 'corporation',
					},
					{
						name: 'Enrich',
						value: 'enrich',
					},
					{
						name: 'Name',
						value: 'name',
					},
				],
				default: 'address',
			},

			// ── Address ────────────────────────────────────────────────
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: {
					show: {
						resource: ['address'],
					},
				},
				options: [
					{
						name: 'Normalize',
						value: 'normalize',
						action: 'Normalize a japanese address',
						description:
							'Normalize a Japanese address into structured components using the official Address Base Registry (ABR)',
					},
				],
				default: 'normalize',
			},
			{
				displayName: 'Address',
				name: 'address',
				type: 'string',
				required: true,
				displayOptions: {
					show: {
						resource: ['address'],
						operation: ['normalize'],
					},
				},
				default: '',
				placeholder: 'e.g. 東京都港区六本木6-10-1',
				description: 'The Japanese address string to normalize',
			},

			// ── Calendar ───────────────────────────────────────────────
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: {
					show: {
						resource: ['calendar'],
					},
				},
				options: [
					{
						name: 'Get Day',
						value: 'getDay',
						action: 'Get japanese calendar info for a date',
						description:
							'Get rokuyo, koyomi notes, zodiac, solar terms, and per-purpose auspiciousness scores for a date',
					},
				],
				default: 'getDay',
			},
			{
				displayName: 'Date',
				name: 'date',
				type: 'string',
				required: true,
				displayOptions: {
					show: {
						resource: ['calendar'],
						operation: ['getDay'],
					},
				},
				default: '',
				placeholder: 'e.g. 2026-07-01',
				description: 'The date to look up, in YYYY-MM-DD format',
			},
			{
				displayName: 'Purpose Categories',
				name: 'categories',
				type: 'string',
				displayOptions: {
					show: {
						resource: ['calendar'],
						operation: ['getDay'],
					},
				},
				default: '',
				placeholder: 'e.g. wedding,moving',
				description:
					'Optional comma-separated purpose categories to score, e.g. wedding, moving, contract',
			},

			// ── Corporation ────────────────────────────────────────────
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: {
					show: {
						resource: ['corporation'],
					},
				},
				options: [
					{
						name: 'Lookup',
						value: 'lookup',
						action: 'Look up a corporation by corporate number',
						description:
							'Resolve a 13-digit Japanese corporate number to the registered company name, address, and corporate type (National Tax Agency data)',
					},
					{
						name: 'Validate',
						value: 'validate',
						action: 'Validate a corporate number',
						description:
							'Check a 13-digit Japanese corporate number: format, checksum, and existence in the registry',
					},
				],
				default: 'lookup',
			},
			{
				displayName: 'Corporate Number',
				name: 'lawId',
				type: 'string',
				required: true,
				displayOptions: {
					show: {
						resource: ['corporation'],
					},
				},
				default: '',
				placeholder: 'e.g. 1234567890123',
				description: 'The 13-digit Japanese corporate number (houjin bangou)',
			},

			// ── Name ───────────────────────────────────────────────────
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: {
					show: {
						resource: ['name'],
					},
				},
				options: [
					{
						name: 'Reading',
						value: 'reading',
						action: 'Estimate the reading of a japanese name',
						description:
							'Estimate the furigana reading of a Japanese personal name, with all attested reading candidates (IPAdic + JMnedict)',
					},
					{
						name: 'Split',
						value: 'split',
						action: 'Split a japanese full name',
						description: 'Split a Japanese full name into family name and given name',
					},
				],
				default: 'reading',
			},
			{
				displayName: 'Name',
				name: 'personName',
				type: 'string',
				required: true,
				displayOptions: {
					show: {
						resource: ['name'],
					},
				},
				default: '',
				placeholder: 'e.g. 東海林裕子',
				description: 'The Japanese full name',
			},

			// ── Enrich ─────────────────────────────────────────────────
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: {
					show: {
						resource: ['enrich'],
					},
				},
				options: [
					{
						name: 'Enrich Record',
						value: 'enrichRecord',
						action: 'Enrich a record in one call',
						description:
							'Normalize address, split/read a name, resolve a corporate number, and look up calendar info in a single call. Provide any subset of fields.',
					},
				],
				default: 'enrichRecord',
			},
			{
				displayName: 'Address',
				name: 'enrichAddress',
				type: 'string',
				displayOptions: {
					show: {
						resource: ['enrich'],
					},
				},
				default: '',
				description: 'Japanese address to normalize',
			},
			{
				displayName: 'Person Name',
				name: 'enrichName',
				type: 'string',
				displayOptions: {
					show: {
						resource: ['enrich'],
					},
				},
				default: '',
				description: 'Japanese personal name to split and read',
			},
			{
				displayName: 'Company Name',
				name: 'enrichCompanyName',
				type: 'string',
				displayOptions: {
					show: {
						resource: ['enrich'],
					},
				},
				default: '',
				description: 'Company name (alternative to corporate number)',
			},
			{
				displayName: 'Corporate Number',
				name: 'enrichCorporateNumber',
				type: 'string',
				displayOptions: {
					show: {
						resource: ['enrich'],
					},
				},
				default: '',
				description: '13-digit Japanese corporate number',
			},
			{
				displayName: 'Date',
				name: 'enrichDate',
				type: 'string',
				displayOptions: {
					show: {
						resource: ['enrich'],
					},
				},
				default: '',
				description: 'Date (YYYY-MM-DD) for calendar info',
			},
			{
				displayName: 'Limit to Components',
				name: 'enrichFields',
				type: 'multiOptions',
				displayOptions: {
					show: {
						resource: ['enrich'],
					},
				},
				options: ENRICH_FIELDS.map((field) => ({ name: field, value: field })),
				default: [],
				description:
					'Limit which components to process. Defaults to the components inferred from the provided fields.',
			},
		],
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];

		const resource = this.getNodeParameter('resource', 0) as string;
		const operation = this.getNodeParameter('operation', 0) as string;
		const authentication = this.getNodeParameter('authentication', 0) as string;

		for (let itemIndex = 0; itemIndex < items.length; itemIndex++) {
			try {
				const request = buildRequest(this, resource, operation, itemIndex);
				request.headers = {
					...request.headers,
					// Channel marker so shirabe.dev can attribute traffic to n8n.
					'X-Client': 'n8n',
				};

				let response: IDataObject;
				if (authentication === 'apiKey') {
					response = (await this.helpers.httpRequestWithAuthentication.call(
						this,
						'shirabeApi',
						request,
					)) as IDataObject;
				} else {
					response = (await this.helpers.httpRequest(request)) as IDataObject;
				}

				returnData.push({
					json: response,
					pairedItem: itemIndex,
				});
			} catch (error) {
				if (this.continueOnFail()) {
					returnData.push({
						json: { error: (error as Error).message },
						error: error as NodeApiError,
						pairedItem: itemIndex,
					});
					continue;
				}
				throw new NodeOperationError(this.getNode(), error as Error, { itemIndex });
			}
		}

		return [returnData];
	}
}

/**
 * Build the HTTP request for the selected resource/operation from the item's
 * node parameters.
 */
function buildRequest(
	ctx: IExecuteFunctions,
	resource: string,
	operation: string,
	itemIndex: number,
): IHttpRequestOptions {
	if (resource === 'address') {
		const address = ctx.getNodeParameter('address', itemIndex) as string;
		return post('/api/v1/address/normalize', { address });
	}

	if (resource === 'calendar') {
		const date = ctx.getNodeParameter('date', itemIndex) as string;
		const categories = ctx.getNodeParameter('categories', itemIndex, '') as string;
		const query = categories
			? `?categories=${encodeURIComponent(
					categories
						.split(',')
						.map((category) => category.trim())
						.filter((category) => category !== '')
						.join(','),
				)}`
			: '';
		return {
			method: 'GET',
			url: `${BASE_URL}/api/v1/calendar/${encodeURIComponent(date)}${query}`,
			json: true,
		};
	}

	if (resource === 'corporation') {
		const lawId = ctx.getNodeParameter('lawId', itemIndex) as string;
		const path = operation === 'validate' ? '/api/v1/corporation/validate' : '/api/v1/corporation/lookup';
		return post(path, { law_id: lawId });
	}

	if (resource === 'name') {
		const personName = ctx.getNodeParameter('personName', itemIndex) as string;
		const path = operation === 'split' ? '/api/v1/text/name-split' : '/api/v1/text/name-reading';
		return post(path, { name: personName });
	}

	if (resource === 'enrich') {
		const record: IDataObject = {};
		const address = ctx.getNodeParameter('enrichAddress', itemIndex, '') as string;
		const personName = ctx.getNodeParameter('enrichName', itemIndex, '') as string;
		const companyName = ctx.getNodeParameter('enrichCompanyName', itemIndex, '') as string;
		const corporateNumber = ctx.getNodeParameter('enrichCorporateNumber', itemIndex, '') as string;
		const date = ctx.getNodeParameter('enrichDate', itemIndex, '') as string;
		if (address) record.address = address;
		if (personName) record.name = personName;
		if (companyName) record.company_name = companyName;
		if (corporateNumber) record.corporate_number = corporateNumber;
		if (date) record.date = date;

		if (Object.keys(record).length === 0) {
			throw new NodeOperationError(
				ctx.getNode(),
				'Provide at least one of: address, person name, company name, corporate number, or date',
				{ itemIndex },
			);
		}

		const fields = ctx.getNodeParameter('enrichFields', itemIndex, []) as string[];
		const body: IDataObject = { record };
		if (fields.length > 0) body.fields = fields;
		return post('/api/v1/enrich', body);
	}

	throw new NodeOperationError(ctx.getNode(), `Unsupported resource: ${resource}`, { itemIndex });
}

/** Build a JSON POST request to a Shirabe endpoint. */
function post(path: string, body: IDataObject): IHttpRequestOptions {
	return {
		method: 'POST',
		url: `${BASE_URL}${path}`,
		body,
		json: true,
	};
}
