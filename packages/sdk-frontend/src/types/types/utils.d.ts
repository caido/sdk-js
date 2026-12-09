import { type Component as VueComponent } from "vue";
import { type API } from "../index";
/**
 * A unique Caido identifier per type.
 * @category Utils
 */
export type ID = string & {
    __id?: never;
};
/**
 * An HTTPQL expression.
 * @example `req.method.eq:"POST"`
 * @category Utils
 */
export type HTTPQL = string & {
    __httpql?: never;
};
/**
 * A STREAMQL expression.
 * @example `ws.raw.cont:"hello"`
 * @category Utils
 */
export type StreamQL = string & {
    __streamql?: never;
};
/**
 * A query input.
 * @example `"req.method.eq:'POST'"`
 * @example `"ws.raw.cont:'hello'"`
 * @category Utils
 */
export type QueryInput = HTTPQL | StreamQL;
/**
 * A {@link https://fontawesome.com/icons|FontAwesome} icon class.
 * @example "fas fa-rocket"
 * @category Utils
 */
export type Icon = string & {
    __icon?: never;
};
/**
 * A set of properties that can be passed to a component.
 * @category Utils
 */
export type ComponentProps = Record<string, unknown>;
/**
 * A set of properties that can be passed to a component definition with the SDK.
 * @category Utils
 */
export type ComponentPropsWithSdk<TProps extends ComponentProps> = TProps & {
    sdk: API;
};
/**
 * A custom component that will be rendered in the UI.
 * @category Utils
 */
export type ComponentDefinition<TProps = ComponentProps> = {
    component: VueComponent<TProps>;
    props?: ComponentProps;
    events?: Record<string, (...args: unknown[]) => void>;
};
/**
 * Utility type for converting endpoint return types to promises.
 * @category Utils
 */
export type PromisifiedReturnType<T extends (...args: unknown[]) => unknown> = ReturnType<T> extends Promise<infer U> ? Promise<U> : Promise<ReturnType<T>>;
/**
 * A handle for a listener.
 * @category Utils
 */
export type ListenerHandle = {
    /**
     * Stop the listener.
     */
    stop: () => void;
};
/**
 * Utility type that prettifies complex types for better IDE display.
 * @category Utils
 */
export type Prettify<T> = {
    [K in keyof T]: T[K];
} & {};
/**
 * Utility type that adds a type discriminator to a type.
 * @category Utils
 */
export type As<TType extends string> = {
    type: TType;
};
/**
 * Generic selection type with main and secondary items.
 * Main represents the primary selected item, secondary represents additional selected items.
 * @category Utils
 */
export type Selection<TId> = {
    kind: "Empty";
} | {
    kind: "Selected";
    main: TId;
    secondary: TId[];
};
/**
 * Visual indicator displayed next to a item label in a tree component.
 * Includes an icon and an associated description.
 * @category Utils
 */
export type AddIndicatorOptions = {
    icon: Icon;
    description: string;
    /**
     * CSS color applied to the indicator icon, e.g. `"#22c55e"` or `"var(--my-color)"`.
     * Defaults to the theme's text color.
     */
    color?: string;
};
/**
 * Providing operations that can be performed on a item indicator.
 * @category Utils
 */
export type Indicator<T extends AddIndicatorOptions = AddIndicatorOptions> = {
    remove: () => void;
    /**
     * Merges the given options into the indicator, keeping its position.
     */
    update: (options: Partial<T>) => void;
};
