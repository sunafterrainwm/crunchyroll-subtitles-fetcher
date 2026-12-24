export type ObjectId = string & {
	__crunchyrollObjectId: true;
};

export type ObjectListId = string & {
	__crunchyrollObjectListId: true;
};

export type ObjectIdOrList = ObjectId | ObjectListId;

export function isValidCrunchyrollObjectId(id: string): id is ObjectId {
	return typeof id === 'string' && (id.length === 9 || id.length === 10 || id.length === 14) && /^[A-Z\d]+$/.test(id);
}

export function objectIdJoin(ids: ObjectId[]): ObjectListId {
	return ids.join(',') as ObjectListId;
}
