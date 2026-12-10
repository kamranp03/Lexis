export type Col = { n: string; t: string; pk?: boolean; fk?: boolean };

export const T_USERS: Col[] = [{ n: 'user_id', t: 'int', pk: true }, { n: 'email', t: 'varchar' }, { n: 'full_name', t: 'varchar' }, { n: 'role', t: 'enum' }, { n: 'created_at', t: 'timestamp' }];
export const T_ORDERS: Col[] = [{ n: 'order_id', t: 'int', pk: true }, { n: 'user_id', t: 'int', fk: true }, { n: 'status', t: 'enum' }, { n: 'total', t: 'decimal' }, { n: 'placed_at', t: 'timestamp' }];
export const T_ITEMS: Col[] = [{ n: 'item_id', t: 'int', pk: true }, { n: 'order_id', t: 'int', fk: true }, { n: 'product_id', t: 'int', fk: true }, { n: 'qty', t: 'int' }];
export const T_PRODUCTS: Col[] = [{ n: 'product_id', t: 'int', pk: true }, { n: 'name', t: 'varchar' }, { n: 'price', t: 'decimal' }, { n: 'stock', t: 'int' }];
export const T_PAYMENTS: Col[] = [{ n: 'payment_id', t: 'int', pk: true }, { n: 'order_id', t: 'int', fk: true }, { n: 'method', t: 'varchar' }, { n: 'amount', t: 'decimal' }];
