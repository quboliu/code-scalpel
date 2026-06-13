import * as $protobuf from "protobufjs";
import Long = require("long");
/** Namespace codescalpel. */
export namespace codescalpel {

    /** Namespace map. */
    namespace map {

        /** Namespace v1. */
        namespace v1 {

            /** Properties of a GridParams. */
            interface IGridParams {

                /** GridParams originX */
                originX?: (number|null);

                /** GridParams originY */
                originY?: (number|null);

                /** GridParams cellSize */
                cellSize?: (number|null);

                /** GridParams cols */
                cols?: (number|null);

                /** GridParams rows */
                rows?: (number|null);
            }

            /** Represents a GridParams. */
            class GridParams implements IGridParams {

                /**
                 * Constructs a new GridParams.
                 * @param [properties] Properties to set
                 */
                constructor(properties?: codescalpel.map.v1.IGridParams);

                /** GridParams originX. */
                public originX: number;

                /** GridParams originY. */
                public originY: number;

                /** GridParams cellSize. */
                public cellSize: number;

                /** GridParams cols. */
                public cols: number;

                /** GridParams rows. */
                public rows: number;

                /**
                 * Creates a new GridParams instance using the specified properties.
                 * @param [properties] Properties to set
                 * @returns GridParams instance
                 */
                public static create(properties?: codescalpel.map.v1.IGridParams): codescalpel.map.v1.GridParams;

                /**
                 * Encodes the specified GridParams message. Does not implicitly {@link codescalpel.map.v1.GridParams.verify|verify} messages.
                 * @param message GridParams message or plain object to encode
                 * @param [writer] Writer to encode to
                 * @returns Writer
                 */
                public static encode(message: codescalpel.map.v1.IGridParams, writer?: $protobuf.Writer): $protobuf.Writer;

                /**
                 * Encodes the specified GridParams message, length delimited. Does not implicitly {@link codescalpel.map.v1.GridParams.verify|verify} messages.
                 * @param message GridParams message or plain object to encode
                 * @param [writer] Writer to encode to
                 * @returns Writer
                 */
                public static encodeDelimited(message: codescalpel.map.v1.IGridParams, writer?: $protobuf.Writer): $protobuf.Writer;

                /**
                 * Decodes a GridParams message from the specified reader or buffer.
                 * @param reader Reader or buffer to decode from
                 * @param [length] Message length if known beforehand
                 * @returns GridParams
                 * @throws {Error} If the payload is not a reader or valid buffer
                 * @throws {$protobuf.util.ProtocolError} If required fields are missing
                 */
                public static decode(reader: ($protobuf.Reader|Uint8Array), length?: number): codescalpel.map.v1.GridParams;

                /**
                 * Decodes a GridParams message from the specified reader or buffer, length delimited.
                 * @param reader Reader or buffer to decode from
                 * @returns GridParams
                 * @throws {Error} If the payload is not a reader or valid buffer
                 * @throws {$protobuf.util.ProtocolError} If required fields are missing
                 */
                public static decodeDelimited(reader: ($protobuf.Reader|Uint8Array)): codescalpel.map.v1.GridParams;

                /**
                 * Verifies a GridParams message.
                 * @param message Plain object to verify
                 * @returns `null` if valid, otherwise the reason why it is not
                 */
                public static verify(message: { [k: string]: any }): (string|null);

                /**
                 * Creates a GridParams message from a plain object. Also converts values to their respective internal types.
                 * @param object Plain object
                 * @returns GridParams
                 */
                public static fromObject(object: { [k: string]: any }): codescalpel.map.v1.GridParams;

                /**
                 * Creates a plain object from a GridParams message. Also converts values to other types if specified.
                 * @param message GridParams
                 * @param [options] Conversion options
                 * @returns Plain object
                 */
                public static toObject(message: codescalpel.map.v1.GridParams, options?: $protobuf.IConversionOptions): { [k: string]: any };

                /**
                 * Converts this GridParams to JSON.
                 * @returns JSON object
                 */
                public toJSON(): { [k: string]: any };

                /**
                 * Gets the default type url for GridParams
                 * @param [typeUrlPrefix] your custom typeUrlPrefix(default "type.googleapis.com")
                 * @returns The default type url
                 */
                public static getTypeUrl(typeUrlPrefix?: string): string;
            }

            /** Properties of a WorldBounds. */
            interface IWorldBounds {

                /** WorldBounds minX */
                minX?: (number|null);

                /** WorldBounds minY */
                minY?: (number|null);

                /** WorldBounds maxX */
                maxX?: (number|null);

                /** WorldBounds maxY */
                maxY?: (number|null);
            }

            /** Represents a WorldBounds. */
            class WorldBounds implements IWorldBounds {

                /**
                 * Constructs a new WorldBounds.
                 * @param [properties] Properties to set
                 */
                constructor(properties?: codescalpel.map.v1.IWorldBounds);

                /** WorldBounds minX. */
                public minX: number;

                /** WorldBounds minY. */
                public minY: number;

                /** WorldBounds maxX. */
                public maxX: number;

                /** WorldBounds maxY. */
                public maxY: number;

                /**
                 * Creates a new WorldBounds instance using the specified properties.
                 * @param [properties] Properties to set
                 * @returns WorldBounds instance
                 */
                public static create(properties?: codescalpel.map.v1.IWorldBounds): codescalpel.map.v1.WorldBounds;

                /**
                 * Encodes the specified WorldBounds message. Does not implicitly {@link codescalpel.map.v1.WorldBounds.verify|verify} messages.
                 * @param message WorldBounds message or plain object to encode
                 * @param [writer] Writer to encode to
                 * @returns Writer
                 */
                public static encode(message: codescalpel.map.v1.IWorldBounds, writer?: $protobuf.Writer): $protobuf.Writer;

                /**
                 * Encodes the specified WorldBounds message, length delimited. Does not implicitly {@link codescalpel.map.v1.WorldBounds.verify|verify} messages.
                 * @param message WorldBounds message or plain object to encode
                 * @param [writer] Writer to encode to
                 * @returns Writer
                 */
                public static encodeDelimited(message: codescalpel.map.v1.IWorldBounds, writer?: $protobuf.Writer): $protobuf.Writer;

                /**
                 * Decodes a WorldBounds message from the specified reader or buffer.
                 * @param reader Reader or buffer to decode from
                 * @param [length] Message length if known beforehand
                 * @returns WorldBounds
                 * @throws {Error} If the payload is not a reader or valid buffer
                 * @throws {$protobuf.util.ProtocolError} If required fields are missing
                 */
                public static decode(reader: ($protobuf.Reader|Uint8Array), length?: number): codescalpel.map.v1.WorldBounds;

                /**
                 * Decodes a WorldBounds message from the specified reader or buffer, length delimited.
                 * @param reader Reader or buffer to decode from
                 * @returns WorldBounds
                 * @throws {Error} If the payload is not a reader or valid buffer
                 * @throws {$protobuf.util.ProtocolError} If required fields are missing
                 */
                public static decodeDelimited(reader: ($protobuf.Reader|Uint8Array)): codescalpel.map.v1.WorldBounds;

                /**
                 * Verifies a WorldBounds message.
                 * @param message Plain object to verify
                 * @returns `null` if valid, otherwise the reason why it is not
                 */
                public static verify(message: { [k: string]: any }): (string|null);

                /**
                 * Creates a WorldBounds message from a plain object. Also converts values to their respective internal types.
                 * @param object Plain object
                 * @returns WorldBounds
                 */
                public static fromObject(object: { [k: string]: any }): codescalpel.map.v1.WorldBounds;

                /**
                 * Creates a plain object from a WorldBounds message. Also converts values to other types if specified.
                 * @param message WorldBounds
                 * @param [options] Conversion options
                 * @returns Plain object
                 */
                public static toObject(message: codescalpel.map.v1.WorldBounds, options?: $protobuf.IConversionOptions): { [k: string]: any };

                /**
                 * Converts this WorldBounds to JSON.
                 * @returns JSON object
                 */
                public toJSON(): { [k: string]: any };

                /**
                 * Gets the default type url for WorldBounds
                 * @param [typeUrlPrefix] your custom typeUrlPrefix(default "type.googleapis.com")
                 * @returns The default type url
                 */
                public static getTypeUrl(typeUrlPrefix?: string): string;
            }

            /** Properties of a LodThresholds. */
            interface ILodThresholds {

                /** LodThresholds z1MaxPx */
                z1MaxPx?: (number|null);

                /** LodThresholds z2MinPx */
                z2MinPx?: (number|null);

                /** LodThresholds z2MaxPx */
                z2MaxPx?: (number|null);
            }

            /** Represents a LodThresholds. */
            class LodThresholds implements ILodThresholds {

                /**
                 * Constructs a new LodThresholds.
                 * @param [properties] Properties to set
                 */
                constructor(properties?: codescalpel.map.v1.ILodThresholds);

                /** LodThresholds z1MaxPx. */
                public z1MaxPx: number;

                /** LodThresholds z2MinPx. */
                public z2MinPx: number;

                /** LodThresholds z2MaxPx. */
                public z2MaxPx: number;

                /**
                 * Creates a new LodThresholds instance using the specified properties.
                 * @param [properties] Properties to set
                 * @returns LodThresholds instance
                 */
                public static create(properties?: codescalpel.map.v1.ILodThresholds): codescalpel.map.v1.LodThresholds;

                /**
                 * Encodes the specified LodThresholds message. Does not implicitly {@link codescalpel.map.v1.LodThresholds.verify|verify} messages.
                 * @param message LodThresholds message or plain object to encode
                 * @param [writer] Writer to encode to
                 * @returns Writer
                 */
                public static encode(message: codescalpel.map.v1.ILodThresholds, writer?: $protobuf.Writer): $protobuf.Writer;

                /**
                 * Encodes the specified LodThresholds message, length delimited. Does not implicitly {@link codescalpel.map.v1.LodThresholds.verify|verify} messages.
                 * @param message LodThresholds message or plain object to encode
                 * @param [writer] Writer to encode to
                 * @returns Writer
                 */
                public static encodeDelimited(message: codescalpel.map.v1.ILodThresholds, writer?: $protobuf.Writer): $protobuf.Writer;

                /**
                 * Decodes a LodThresholds message from the specified reader or buffer.
                 * @param reader Reader or buffer to decode from
                 * @param [length] Message length if known beforehand
                 * @returns LodThresholds
                 * @throws {Error} If the payload is not a reader or valid buffer
                 * @throws {$protobuf.util.ProtocolError} If required fields are missing
                 */
                public static decode(reader: ($protobuf.Reader|Uint8Array), length?: number): codescalpel.map.v1.LodThresholds;

                /**
                 * Decodes a LodThresholds message from the specified reader or buffer, length delimited.
                 * @param reader Reader or buffer to decode from
                 * @returns LodThresholds
                 * @throws {Error} If the payload is not a reader or valid buffer
                 * @throws {$protobuf.util.ProtocolError} If required fields are missing
                 */
                public static decodeDelimited(reader: ($protobuf.Reader|Uint8Array)): codescalpel.map.v1.LodThresholds;

                /**
                 * Verifies a LodThresholds message.
                 * @param message Plain object to verify
                 * @returns `null` if valid, otherwise the reason why it is not
                 */
                public static verify(message: { [k: string]: any }): (string|null);

                /**
                 * Creates a LodThresholds message from a plain object. Also converts values to their respective internal types.
                 * @param object Plain object
                 * @returns LodThresholds
                 */
                public static fromObject(object: { [k: string]: any }): codescalpel.map.v1.LodThresholds;

                /**
                 * Creates a plain object from a LodThresholds message. Also converts values to other types if specified.
                 * @param message LodThresholds
                 * @param [options] Conversion options
                 * @returns Plain object
                 */
                public static toObject(message: codescalpel.map.v1.LodThresholds, options?: $protobuf.IConversionOptions): { [k: string]: any };

                /**
                 * Converts this LodThresholds to JSON.
                 * @returns JSON object
                 */
                public toJSON(): { [k: string]: any };

                /**
                 * Gets the default type url for LodThresholds
                 * @param [typeUrlPrefix] your custom typeUrlPrefix(default "type.googleapis.com")
                 * @returns The default type url
                 */
                public static getTypeUrl(typeUrlPrefix?: string): string;
            }

            /** Properties of an EdgeColumns. */
            interface IEdgeColumns {

                /** EdgeColumns points */
                points?: (number[]|null);

                /** EdgeColumns offset */
                offset?: (number[]|null);

                /** EdgeColumns sourcePortX */
                sourcePortX?: (number[]|null);

                /** EdgeColumns sourcePortY */
                sourcePortY?: (number[]|null);

                /** EdgeColumns targetPortX */
                targetPortX?: (number[]|null);

                /** EdgeColumns targetPortY */
                targetPortY?: (number[]|null);

                /** EdgeColumns arrow */
                arrow?: (number[]|null);

                /** EdgeColumns semanticClass */
                semanticClass?: (string[]|null);

                /** EdgeColumns weight */
                weight?: (number[]|null);

                /** EdgeColumns cornerRadius */
                cornerRadius?: (number[]|null);

                /** EdgeColumns crossCommunity */
                crossCommunity?: (boolean[]|null);

                /** EdgeColumns communityA */
                communityA?: (string[]|null);

                /** EdgeColumns communityB */
                communityB?: (string[]|null);

                /** EdgeColumns sourceId */
                sourceId?: (string[]|null);

                /** EdgeColumns targetId */
                targetId?: (string[]|null);
            }

            /** Represents an EdgeColumns. */
            class EdgeColumns implements IEdgeColumns {

                /**
                 * Constructs a new EdgeColumns.
                 * @param [properties] Properties to set
                 */
                constructor(properties?: codescalpel.map.v1.IEdgeColumns);

                /** EdgeColumns points. */
                public points: number[];

                /** EdgeColumns offset. */
                public offset: number[];

                /** EdgeColumns sourcePortX. */
                public sourcePortX: number[];

                /** EdgeColumns sourcePortY. */
                public sourcePortY: number[];

                /** EdgeColumns targetPortX. */
                public targetPortX: number[];

                /** EdgeColumns targetPortY. */
                public targetPortY: number[];

                /** EdgeColumns arrow. */
                public arrow: number[];

                /** EdgeColumns semanticClass. */
                public semanticClass: string[];

                /** EdgeColumns weight. */
                public weight: number[];

                /** EdgeColumns cornerRadius. */
                public cornerRadius: number[];

                /** EdgeColumns crossCommunity. */
                public crossCommunity: boolean[];

                /** EdgeColumns communityA. */
                public communityA: string[];

                /** EdgeColumns communityB. */
                public communityB: string[];

                /** EdgeColumns sourceId. */
                public sourceId: string[];

                /** EdgeColumns targetId. */
                public targetId: string[];

                /**
                 * Creates a new EdgeColumns instance using the specified properties.
                 * @param [properties] Properties to set
                 * @returns EdgeColumns instance
                 */
                public static create(properties?: codescalpel.map.v1.IEdgeColumns): codescalpel.map.v1.EdgeColumns;

                /**
                 * Encodes the specified EdgeColumns message. Does not implicitly {@link codescalpel.map.v1.EdgeColumns.verify|verify} messages.
                 * @param message EdgeColumns message or plain object to encode
                 * @param [writer] Writer to encode to
                 * @returns Writer
                 */
                public static encode(message: codescalpel.map.v1.IEdgeColumns, writer?: $protobuf.Writer): $protobuf.Writer;

                /**
                 * Encodes the specified EdgeColumns message, length delimited. Does not implicitly {@link codescalpel.map.v1.EdgeColumns.verify|verify} messages.
                 * @param message EdgeColumns message or plain object to encode
                 * @param [writer] Writer to encode to
                 * @returns Writer
                 */
                public static encodeDelimited(message: codescalpel.map.v1.IEdgeColumns, writer?: $protobuf.Writer): $protobuf.Writer;

                /**
                 * Decodes an EdgeColumns message from the specified reader or buffer.
                 * @param reader Reader or buffer to decode from
                 * @param [length] Message length if known beforehand
                 * @returns EdgeColumns
                 * @throws {Error} If the payload is not a reader or valid buffer
                 * @throws {$protobuf.util.ProtocolError} If required fields are missing
                 */
                public static decode(reader: ($protobuf.Reader|Uint8Array), length?: number): codescalpel.map.v1.EdgeColumns;

                /**
                 * Decodes an EdgeColumns message from the specified reader or buffer, length delimited.
                 * @param reader Reader or buffer to decode from
                 * @returns EdgeColumns
                 * @throws {Error} If the payload is not a reader or valid buffer
                 * @throws {$protobuf.util.ProtocolError} If required fields are missing
                 */
                public static decodeDelimited(reader: ($protobuf.Reader|Uint8Array)): codescalpel.map.v1.EdgeColumns;

                /**
                 * Verifies an EdgeColumns message.
                 * @param message Plain object to verify
                 * @returns `null` if valid, otherwise the reason why it is not
                 */
                public static verify(message: { [k: string]: any }): (string|null);

                /**
                 * Creates an EdgeColumns message from a plain object. Also converts values to their respective internal types.
                 * @param object Plain object
                 * @returns EdgeColumns
                 */
                public static fromObject(object: { [k: string]: any }): codescalpel.map.v1.EdgeColumns;

                /**
                 * Creates a plain object from an EdgeColumns message. Also converts values to other types if specified.
                 * @param message EdgeColumns
                 * @param [options] Conversion options
                 * @returns Plain object
                 */
                public static toObject(message: codescalpel.map.v1.EdgeColumns, options?: $protobuf.IConversionOptions): { [k: string]: any };

                /**
                 * Converts this EdgeColumns to JSON.
                 * @returns JSON object
                 */
                public toJSON(): { [k: string]: any };

                /**
                 * Gets the default type url for EdgeColumns
                 * @param [typeUrlPrefix] your custom typeUrlPrefix(default "type.googleapis.com")
                 * @returns The default type url
                 */
                public static getTypeUrl(typeUrlPrefix?: string): string;
            }

            /** Properties of a CardColumns. */
            interface ICardColumns {

                /** CardColumns id */
                id?: (string[]|null);

                /** CardColumns x */
                x?: (number[]|null);

                /** CardColumns y */
                y?: (number[]|null);

                /** CardColumns w */
                w?: (number[]|null);

                /** CardColumns h */
                h?: (number[]|null);

                /** CardColumns title */
                title?: (string[]|null);

                /** CardColumns subtitle */
                subtitle?: (string[]|null);

                /** CardColumns communityId */
                communityId?: (string[]|null);

                /** CardColumns level */
                level?: (number[]|null);

                /** CardColumns symbolCount */
                symbolCount?: (number[]|null);

                /** CardColumns areaTier */
                areaTier?: (number[]|null);
            }

            /** Represents a CardColumns. */
            class CardColumns implements ICardColumns {

                /**
                 * Constructs a new CardColumns.
                 * @param [properties] Properties to set
                 */
                constructor(properties?: codescalpel.map.v1.ICardColumns);

                /** CardColumns id. */
                public id: string[];

                /** CardColumns x. */
                public x: number[];

                /** CardColumns y. */
                public y: number[];

                /** CardColumns w. */
                public w: number[];

                /** CardColumns h. */
                public h: number[];

                /** CardColumns title. */
                public title: string[];

                /** CardColumns subtitle. */
                public subtitle: string[];

                /** CardColumns communityId. */
                public communityId: string[];

                /** CardColumns level. */
                public level: number[];

                /** CardColumns symbolCount. */
                public symbolCount: number[];

                /** CardColumns areaTier. */
                public areaTier: number[];

                /**
                 * Creates a new CardColumns instance using the specified properties.
                 * @param [properties] Properties to set
                 * @returns CardColumns instance
                 */
                public static create(properties?: codescalpel.map.v1.ICardColumns): codescalpel.map.v1.CardColumns;

                /**
                 * Encodes the specified CardColumns message. Does not implicitly {@link codescalpel.map.v1.CardColumns.verify|verify} messages.
                 * @param message CardColumns message or plain object to encode
                 * @param [writer] Writer to encode to
                 * @returns Writer
                 */
                public static encode(message: codescalpel.map.v1.ICardColumns, writer?: $protobuf.Writer): $protobuf.Writer;

                /**
                 * Encodes the specified CardColumns message, length delimited. Does not implicitly {@link codescalpel.map.v1.CardColumns.verify|verify} messages.
                 * @param message CardColumns message or plain object to encode
                 * @param [writer] Writer to encode to
                 * @returns Writer
                 */
                public static encodeDelimited(message: codescalpel.map.v1.ICardColumns, writer?: $protobuf.Writer): $protobuf.Writer;

                /**
                 * Decodes a CardColumns message from the specified reader or buffer.
                 * @param reader Reader or buffer to decode from
                 * @param [length] Message length if known beforehand
                 * @returns CardColumns
                 * @throws {Error} If the payload is not a reader or valid buffer
                 * @throws {$protobuf.util.ProtocolError} If required fields are missing
                 */
                public static decode(reader: ($protobuf.Reader|Uint8Array), length?: number): codescalpel.map.v1.CardColumns;

                /**
                 * Decodes a CardColumns message from the specified reader or buffer, length delimited.
                 * @param reader Reader or buffer to decode from
                 * @returns CardColumns
                 * @throws {Error} If the payload is not a reader or valid buffer
                 * @throws {$protobuf.util.ProtocolError} If required fields are missing
                 */
                public static decodeDelimited(reader: ($protobuf.Reader|Uint8Array)): codescalpel.map.v1.CardColumns;

                /**
                 * Verifies a CardColumns message.
                 * @param message Plain object to verify
                 * @returns `null` if valid, otherwise the reason why it is not
                 */
                public static verify(message: { [k: string]: any }): (string|null);

                /**
                 * Creates a CardColumns message from a plain object. Also converts values to their respective internal types.
                 * @param object Plain object
                 * @returns CardColumns
                 */
                public static fromObject(object: { [k: string]: any }): codescalpel.map.v1.CardColumns;

                /**
                 * Creates a plain object from a CardColumns message. Also converts values to other types if specified.
                 * @param message CardColumns
                 * @param [options] Conversion options
                 * @returns Plain object
                 */
                public static toObject(message: codescalpel.map.v1.CardColumns, options?: $protobuf.IConversionOptions): { [k: string]: any };

                /**
                 * Converts this CardColumns to JSON.
                 * @returns JSON object
                 */
                public toJSON(): { [k: string]: any };

                /**
                 * Gets the default type url for CardColumns
                 * @param [typeUrlPrefix] your custom typeUrlPrefix(default "type.googleapis.com")
                 * @returns The default type url
                 */
                public static getTypeUrl(typeUrlPrefix?: string): string;
            }

            /** Properties of a ContainerColumns. */
            interface IContainerColumns {

                /** ContainerColumns id */
                id?: (string[]|null);

                /** ContainerColumns x */
                x?: (number[]|null);

                /** ContainerColumns y */
                y?: (number[]|null);

                /** ContainerColumns w */
                w?: (number[]|null);

                /** ContainerColumns h */
                h?: (number[]|null);

                /** ContainerColumns level */
                level?: (number[]|null);

                /** ContainerColumns label */
                label?: (string[]|null);

                /** ContainerColumns nodeCount */
                nodeCount?: (number[]|null);

                /** ContainerColumns fileCount */
                fileCount?: (number[]|null);
            }

            /** Represents a ContainerColumns. */
            class ContainerColumns implements IContainerColumns {

                /**
                 * Constructs a new ContainerColumns.
                 * @param [properties] Properties to set
                 */
                constructor(properties?: codescalpel.map.v1.IContainerColumns);

                /** ContainerColumns id. */
                public id: string[];

                /** ContainerColumns x. */
                public x: number[];

                /** ContainerColumns y. */
                public y: number[];

                /** ContainerColumns w. */
                public w: number[];

                /** ContainerColumns h. */
                public h: number[];

                /** ContainerColumns level. */
                public level: number[];

                /** ContainerColumns label. */
                public label: string[];

                /** ContainerColumns nodeCount. */
                public nodeCount: number[];

                /** ContainerColumns fileCount. */
                public fileCount: number[];

                /**
                 * Creates a new ContainerColumns instance using the specified properties.
                 * @param [properties] Properties to set
                 * @returns ContainerColumns instance
                 */
                public static create(properties?: codescalpel.map.v1.IContainerColumns): codescalpel.map.v1.ContainerColumns;

                /**
                 * Encodes the specified ContainerColumns message. Does not implicitly {@link codescalpel.map.v1.ContainerColumns.verify|verify} messages.
                 * @param message ContainerColumns message or plain object to encode
                 * @param [writer] Writer to encode to
                 * @returns Writer
                 */
                public static encode(message: codescalpel.map.v1.IContainerColumns, writer?: $protobuf.Writer): $protobuf.Writer;

                /**
                 * Encodes the specified ContainerColumns message, length delimited. Does not implicitly {@link codescalpel.map.v1.ContainerColumns.verify|verify} messages.
                 * @param message ContainerColumns message or plain object to encode
                 * @param [writer] Writer to encode to
                 * @returns Writer
                 */
                public static encodeDelimited(message: codescalpel.map.v1.IContainerColumns, writer?: $protobuf.Writer): $protobuf.Writer;

                /**
                 * Decodes a ContainerColumns message from the specified reader or buffer.
                 * @param reader Reader or buffer to decode from
                 * @param [length] Message length if known beforehand
                 * @returns ContainerColumns
                 * @throws {Error} If the payload is not a reader or valid buffer
                 * @throws {$protobuf.util.ProtocolError} If required fields are missing
                 */
                public static decode(reader: ($protobuf.Reader|Uint8Array), length?: number): codescalpel.map.v1.ContainerColumns;

                /**
                 * Decodes a ContainerColumns message from the specified reader or buffer, length delimited.
                 * @param reader Reader or buffer to decode from
                 * @returns ContainerColumns
                 * @throws {Error} If the payload is not a reader or valid buffer
                 * @throws {$protobuf.util.ProtocolError} If required fields are missing
                 */
                public static decodeDelimited(reader: ($protobuf.Reader|Uint8Array)): codescalpel.map.v1.ContainerColumns;

                /**
                 * Verifies a ContainerColumns message.
                 * @param message Plain object to verify
                 * @returns `null` if valid, otherwise the reason why it is not
                 */
                public static verify(message: { [k: string]: any }): (string|null);

                /**
                 * Creates a ContainerColumns message from a plain object. Also converts values to their respective internal types.
                 * @param object Plain object
                 * @returns ContainerColumns
                 */
                public static fromObject(object: { [k: string]: any }): codescalpel.map.v1.ContainerColumns;

                /**
                 * Creates a plain object from a ContainerColumns message. Also converts values to other types if specified.
                 * @param message ContainerColumns
                 * @param [options] Conversion options
                 * @returns Plain object
                 */
                public static toObject(message: codescalpel.map.v1.ContainerColumns, options?: $protobuf.IConversionOptions): { [k: string]: any };

                /**
                 * Converts this ContainerColumns to JSON.
                 * @returns JSON object
                 */
                public toJSON(): { [k: string]: any };

                /**
                 * Gets the default type url for ContainerColumns
                 * @param [typeUrlPrefix] your custom typeUrlPrefix(default "type.googleapis.com")
                 * @returns The default type url
                 */
                public static getTypeUrl(typeUrlPrefix?: string): string;
            }

            /** Properties of a LowClarityLayer. */
            interface ILowClarityLayer {

                /** LowClarityLayer containers */
                containers?: (codescalpel.map.v1.IContainerColumns|null);

                /** LowClarityLayer edges */
                edges?: (codescalpel.map.v1.IEdgeColumns|null);
            }

            /** Represents a LowClarityLayer. */
            class LowClarityLayer implements ILowClarityLayer {

                /**
                 * Constructs a new LowClarityLayer.
                 * @param [properties] Properties to set
                 */
                constructor(properties?: codescalpel.map.v1.ILowClarityLayer);

                /** LowClarityLayer containers. */
                public containers?: (codescalpel.map.v1.IContainerColumns|null);

                /** LowClarityLayer edges. */
                public edges?: (codescalpel.map.v1.IEdgeColumns|null);

                /**
                 * Creates a new LowClarityLayer instance using the specified properties.
                 * @param [properties] Properties to set
                 * @returns LowClarityLayer instance
                 */
                public static create(properties?: codescalpel.map.v1.ILowClarityLayer): codescalpel.map.v1.LowClarityLayer;

                /**
                 * Encodes the specified LowClarityLayer message. Does not implicitly {@link codescalpel.map.v1.LowClarityLayer.verify|verify} messages.
                 * @param message LowClarityLayer message or plain object to encode
                 * @param [writer] Writer to encode to
                 * @returns Writer
                 */
                public static encode(message: codescalpel.map.v1.ILowClarityLayer, writer?: $protobuf.Writer): $protobuf.Writer;

                /**
                 * Encodes the specified LowClarityLayer message, length delimited. Does not implicitly {@link codescalpel.map.v1.LowClarityLayer.verify|verify} messages.
                 * @param message LowClarityLayer message or plain object to encode
                 * @param [writer] Writer to encode to
                 * @returns Writer
                 */
                public static encodeDelimited(message: codescalpel.map.v1.ILowClarityLayer, writer?: $protobuf.Writer): $protobuf.Writer;

                /**
                 * Decodes a LowClarityLayer message from the specified reader or buffer.
                 * @param reader Reader or buffer to decode from
                 * @param [length] Message length if known beforehand
                 * @returns LowClarityLayer
                 * @throws {Error} If the payload is not a reader or valid buffer
                 * @throws {$protobuf.util.ProtocolError} If required fields are missing
                 */
                public static decode(reader: ($protobuf.Reader|Uint8Array), length?: number): codescalpel.map.v1.LowClarityLayer;

                /**
                 * Decodes a LowClarityLayer message from the specified reader or buffer, length delimited.
                 * @param reader Reader or buffer to decode from
                 * @returns LowClarityLayer
                 * @throws {Error} If the payload is not a reader or valid buffer
                 * @throws {$protobuf.util.ProtocolError} If required fields are missing
                 */
                public static decodeDelimited(reader: ($protobuf.Reader|Uint8Array)): codescalpel.map.v1.LowClarityLayer;

                /**
                 * Verifies a LowClarityLayer message.
                 * @param message Plain object to verify
                 * @returns `null` if valid, otherwise the reason why it is not
                 */
                public static verify(message: { [k: string]: any }): (string|null);

                /**
                 * Creates a LowClarityLayer message from a plain object. Also converts values to their respective internal types.
                 * @param object Plain object
                 * @returns LowClarityLayer
                 */
                public static fromObject(object: { [k: string]: any }): codescalpel.map.v1.LowClarityLayer;

                /**
                 * Creates a plain object from a LowClarityLayer message. Also converts values to other types if specified.
                 * @param message LowClarityLayer
                 * @param [options] Conversion options
                 * @returns Plain object
                 */
                public static toObject(message: codescalpel.map.v1.LowClarityLayer, options?: $protobuf.IConversionOptions): { [k: string]: any };

                /**
                 * Converts this LowClarityLayer to JSON.
                 * @returns JSON object
                 */
                public toJSON(): { [k: string]: any };

                /**
                 * Gets the default type url for LowClarityLayer
                 * @param [typeUrlPrefix] your custom typeUrlPrefix(default "type.googleapis.com")
                 * @returns The default type url
                 */
                public static getTypeUrl(typeUrlPrefix?: string): string;
            }

            /** Properties of a CellIndex. */
            interface ICellIndex {

                /** CellIndex lod */
                lod?: (number|null);

                /** CellIndex cellX */
                cellX?: (number[]|null);

                /** CellIndex cellY */
                cellY?: (number[]|null);
            }

            /** Represents a CellIndex. */
            class CellIndex implements ICellIndex {

                /**
                 * Constructs a new CellIndex.
                 * @param [properties] Properties to set
                 */
                constructor(properties?: codescalpel.map.v1.ICellIndex);

                /** CellIndex lod. */
                public lod: number;

                /** CellIndex cellX. */
                public cellX: number[];

                /** CellIndex cellY. */
                public cellY: number[];

                /**
                 * Creates a new CellIndex instance using the specified properties.
                 * @param [properties] Properties to set
                 * @returns CellIndex instance
                 */
                public static create(properties?: codescalpel.map.v1.ICellIndex): codescalpel.map.v1.CellIndex;

                /**
                 * Encodes the specified CellIndex message. Does not implicitly {@link codescalpel.map.v1.CellIndex.verify|verify} messages.
                 * @param message CellIndex message or plain object to encode
                 * @param [writer] Writer to encode to
                 * @returns Writer
                 */
                public static encode(message: codescalpel.map.v1.ICellIndex, writer?: $protobuf.Writer): $protobuf.Writer;

                /**
                 * Encodes the specified CellIndex message, length delimited. Does not implicitly {@link codescalpel.map.v1.CellIndex.verify|verify} messages.
                 * @param message CellIndex message or plain object to encode
                 * @param [writer] Writer to encode to
                 * @returns Writer
                 */
                public static encodeDelimited(message: codescalpel.map.v1.ICellIndex, writer?: $protobuf.Writer): $protobuf.Writer;

                /**
                 * Decodes a CellIndex message from the specified reader or buffer.
                 * @param reader Reader or buffer to decode from
                 * @param [length] Message length if known beforehand
                 * @returns CellIndex
                 * @throws {Error} If the payload is not a reader or valid buffer
                 * @throws {$protobuf.util.ProtocolError} If required fields are missing
                 */
                public static decode(reader: ($protobuf.Reader|Uint8Array), length?: number): codescalpel.map.v1.CellIndex;

                /**
                 * Decodes a CellIndex message from the specified reader or buffer, length delimited.
                 * @param reader Reader or buffer to decode from
                 * @returns CellIndex
                 * @throws {Error} If the payload is not a reader or valid buffer
                 * @throws {$protobuf.util.ProtocolError} If required fields are missing
                 */
                public static decodeDelimited(reader: ($protobuf.Reader|Uint8Array)): codescalpel.map.v1.CellIndex;

                /**
                 * Verifies a CellIndex message.
                 * @param message Plain object to verify
                 * @returns `null` if valid, otherwise the reason why it is not
                 */
                public static verify(message: { [k: string]: any }): (string|null);

                /**
                 * Creates a CellIndex message from a plain object. Also converts values to their respective internal types.
                 * @param object Plain object
                 * @returns CellIndex
                 */
                public static fromObject(object: { [k: string]: any }): codescalpel.map.v1.CellIndex;

                /**
                 * Creates a plain object from a CellIndex message. Also converts values to other types if specified.
                 * @param message CellIndex
                 * @param [options] Conversion options
                 * @returns Plain object
                 */
                public static toObject(message: codescalpel.map.v1.CellIndex, options?: $protobuf.IConversionOptions): { [k: string]: any };

                /**
                 * Converts this CellIndex to JSON.
                 * @returns JSON object
                 */
                public toJSON(): { [k: string]: any };

                /**
                 * Gets the default type url for CellIndex
                 * @param [typeUrlPrefix] your custom typeUrlPrefix(default "type.googleapis.com")
                 * @returns The default type url
                 */
                public static getTypeUrl(typeUrlPrefix?: string): string;
            }

            /** Properties of a LabelSet. */
            interface ILabelSet {

                /** LabelSet x */
                x?: (number[]|null);

                /** LabelSet y */
                y?: (number[]|null);

                /** LabelSet text */
                text?: (string[]|null);

                /** LabelSet importance */
                importance?: (number[]|null);

                /** LabelSet minLod */
                minLod?: (number[]|null);

                /** LabelSet kind */
                kind?: (number[]|null);
            }

            /** Represents a LabelSet. */
            class LabelSet implements ILabelSet {

                /**
                 * Constructs a new LabelSet.
                 * @param [properties] Properties to set
                 */
                constructor(properties?: codescalpel.map.v1.ILabelSet);

                /** LabelSet x. */
                public x: number[];

                /** LabelSet y. */
                public y: number[];

                /** LabelSet text. */
                public text: string[];

                /** LabelSet importance. */
                public importance: number[];

                /** LabelSet minLod. */
                public minLod: number[];

                /** LabelSet kind. */
                public kind: number[];

                /**
                 * Creates a new LabelSet instance using the specified properties.
                 * @param [properties] Properties to set
                 * @returns LabelSet instance
                 */
                public static create(properties?: codescalpel.map.v1.ILabelSet): codescalpel.map.v1.LabelSet;

                /**
                 * Encodes the specified LabelSet message. Does not implicitly {@link codescalpel.map.v1.LabelSet.verify|verify} messages.
                 * @param message LabelSet message or plain object to encode
                 * @param [writer] Writer to encode to
                 * @returns Writer
                 */
                public static encode(message: codescalpel.map.v1.ILabelSet, writer?: $protobuf.Writer): $protobuf.Writer;

                /**
                 * Encodes the specified LabelSet message, length delimited. Does not implicitly {@link codescalpel.map.v1.LabelSet.verify|verify} messages.
                 * @param message LabelSet message or plain object to encode
                 * @param [writer] Writer to encode to
                 * @returns Writer
                 */
                public static encodeDelimited(message: codescalpel.map.v1.ILabelSet, writer?: $protobuf.Writer): $protobuf.Writer;

                /**
                 * Decodes a LabelSet message from the specified reader or buffer.
                 * @param reader Reader or buffer to decode from
                 * @param [length] Message length if known beforehand
                 * @returns LabelSet
                 * @throws {Error} If the payload is not a reader or valid buffer
                 * @throws {$protobuf.util.ProtocolError} If required fields are missing
                 */
                public static decode(reader: ($protobuf.Reader|Uint8Array), length?: number): codescalpel.map.v1.LabelSet;

                /**
                 * Decodes a LabelSet message from the specified reader or buffer, length delimited.
                 * @param reader Reader or buffer to decode from
                 * @returns LabelSet
                 * @throws {Error} If the payload is not a reader or valid buffer
                 * @throws {$protobuf.util.ProtocolError} If required fields are missing
                 */
                public static decodeDelimited(reader: ($protobuf.Reader|Uint8Array)): codescalpel.map.v1.LabelSet;

                /**
                 * Verifies a LabelSet message.
                 * @param message Plain object to verify
                 * @returns `null` if valid, otherwise the reason why it is not
                 */
                public static verify(message: { [k: string]: any }): (string|null);

                /**
                 * Creates a LabelSet message from a plain object. Also converts values to their respective internal types.
                 * @param object Plain object
                 * @returns LabelSet
                 */
                public static fromObject(object: { [k: string]: any }): codescalpel.map.v1.LabelSet;

                /**
                 * Creates a plain object from a LabelSet message. Also converts values to other types if specified.
                 * @param message LabelSet
                 * @param [options] Conversion options
                 * @returns Plain object
                 */
                public static toObject(message: codescalpel.map.v1.LabelSet, options?: $protobuf.IConversionOptions): { [k: string]: any };

                /**
                 * Converts this LabelSet to JSON.
                 * @returns JSON object
                 */
                public toJSON(): { [k: string]: any };

                /**
                 * Gets the default type url for LabelSet
                 * @param [typeUrlPrefix] your custom typeUrlPrefix(default "type.googleapis.com")
                 * @returns The default type url
                 */
                public static getTypeUrl(typeUrlPrefix?: string): string;
            }

            /** Properties of a MapManifest. */
            interface IMapManifest {

                /** MapManifest projectId */
                projectId?: (string|null);

                /** MapManifest layoutVersion */
                layoutVersion?: (string|null);

                /** MapManifest bounds */
                bounds?: (codescalpel.map.v1.IWorldBounds|null);

                /** MapManifest thresholds */
                thresholds?: (codescalpel.map.v1.ILodThresholds|null);

                /** MapManifest lods */
                lods?: (number[]|null);

                /** MapManifest grids */
                grids?: ({ [k: string]: codescalpel.map.v1.IGridParams }|null);

                /** MapManifest cellIndex */
                cellIndex?: (codescalpel.map.v1.ICellIndex[]|null);

                /** MapManifest lowClarity */
                lowClarity?: (codescalpel.map.v1.ILowClarityLayer|null);

                /** MapManifest communityLabels */
                communityLabels?: (codescalpel.map.v1.ILabelSet|null);

                /** MapManifest nodeCount */
                nodeCount?: (number|null);

                /** MapManifest fileCount */
                fileCount?: (number|null);

                /** MapManifest communityCount */
                communityCount?: (number|null);
            }

            /** Represents a MapManifest. */
            class MapManifest implements IMapManifest {

                /**
                 * Constructs a new MapManifest.
                 * @param [properties] Properties to set
                 */
                constructor(properties?: codescalpel.map.v1.IMapManifest);

                /** MapManifest projectId. */
                public projectId: string;

                /** MapManifest layoutVersion. */
                public layoutVersion: string;

                /** MapManifest bounds. */
                public bounds?: (codescalpel.map.v1.IWorldBounds|null);

                /** MapManifest thresholds. */
                public thresholds?: (codescalpel.map.v1.ILodThresholds|null);

                /** MapManifest lods. */
                public lods: number[];

                /** MapManifest grids. */
                public grids: { [k: string]: codescalpel.map.v1.IGridParams };

                /** MapManifest cellIndex. */
                public cellIndex: codescalpel.map.v1.ICellIndex[];

                /** MapManifest lowClarity. */
                public lowClarity?: (codescalpel.map.v1.ILowClarityLayer|null);

                /** MapManifest communityLabels. */
                public communityLabels?: (codescalpel.map.v1.ILabelSet|null);

                /** MapManifest nodeCount. */
                public nodeCount: number;

                /** MapManifest fileCount. */
                public fileCount: number;

                /** MapManifest communityCount. */
                public communityCount: number;

                /**
                 * Creates a new MapManifest instance using the specified properties.
                 * @param [properties] Properties to set
                 * @returns MapManifest instance
                 */
                public static create(properties?: codescalpel.map.v1.IMapManifest): codescalpel.map.v1.MapManifest;

                /**
                 * Encodes the specified MapManifest message. Does not implicitly {@link codescalpel.map.v1.MapManifest.verify|verify} messages.
                 * @param message MapManifest message or plain object to encode
                 * @param [writer] Writer to encode to
                 * @returns Writer
                 */
                public static encode(message: codescalpel.map.v1.IMapManifest, writer?: $protobuf.Writer): $protobuf.Writer;

                /**
                 * Encodes the specified MapManifest message, length delimited. Does not implicitly {@link codescalpel.map.v1.MapManifest.verify|verify} messages.
                 * @param message MapManifest message or plain object to encode
                 * @param [writer] Writer to encode to
                 * @returns Writer
                 */
                public static encodeDelimited(message: codescalpel.map.v1.IMapManifest, writer?: $protobuf.Writer): $protobuf.Writer;

                /**
                 * Decodes a MapManifest message from the specified reader or buffer.
                 * @param reader Reader or buffer to decode from
                 * @param [length] Message length if known beforehand
                 * @returns MapManifest
                 * @throws {Error} If the payload is not a reader or valid buffer
                 * @throws {$protobuf.util.ProtocolError} If required fields are missing
                 */
                public static decode(reader: ($protobuf.Reader|Uint8Array), length?: number): codescalpel.map.v1.MapManifest;

                /**
                 * Decodes a MapManifest message from the specified reader or buffer, length delimited.
                 * @param reader Reader or buffer to decode from
                 * @returns MapManifest
                 * @throws {Error} If the payload is not a reader or valid buffer
                 * @throws {$protobuf.util.ProtocolError} If required fields are missing
                 */
                public static decodeDelimited(reader: ($protobuf.Reader|Uint8Array)): codescalpel.map.v1.MapManifest;

                /**
                 * Verifies a MapManifest message.
                 * @param message Plain object to verify
                 * @returns `null` if valid, otherwise the reason why it is not
                 */
                public static verify(message: { [k: string]: any }): (string|null);

                /**
                 * Creates a MapManifest message from a plain object. Also converts values to their respective internal types.
                 * @param object Plain object
                 * @returns MapManifest
                 */
                public static fromObject(object: { [k: string]: any }): codescalpel.map.v1.MapManifest;

                /**
                 * Creates a plain object from a MapManifest message. Also converts values to other types if specified.
                 * @param message MapManifest
                 * @param [options] Conversion options
                 * @returns Plain object
                 */
                public static toObject(message: codescalpel.map.v1.MapManifest, options?: $protobuf.IConversionOptions): { [k: string]: any };

                /**
                 * Converts this MapManifest to JSON.
                 * @returns JSON object
                 */
                public toJSON(): { [k: string]: any };

                /**
                 * Gets the default type url for MapManifest
                 * @param [typeUrlPrefix] your custom typeUrlPrefix(default "type.googleapis.com")
                 * @returns The default type url
                 */
                public static getTypeUrl(typeUrlPrefix?: string): string;
            }

            /** Properties of a MapTileBatch. */
            interface IMapTileBatch {

                /** MapTileBatch projectId */
                projectId?: (string|null);

                /** MapTileBatch layoutVersion */
                layoutVersion?: (string|null);

                /** MapTileBatch tiles */
                tiles?: (codescalpel.map.v1.IMapTile[]|null);
            }

            /** Represents a MapTileBatch. */
            class MapTileBatch implements IMapTileBatch {

                /**
                 * Constructs a new MapTileBatch.
                 * @param [properties] Properties to set
                 */
                constructor(properties?: codescalpel.map.v1.IMapTileBatch);

                /** MapTileBatch projectId. */
                public projectId: string;

                /** MapTileBatch layoutVersion. */
                public layoutVersion: string;

                /** MapTileBatch tiles. */
                public tiles: codescalpel.map.v1.IMapTile[];

                /**
                 * Creates a new MapTileBatch instance using the specified properties.
                 * @param [properties] Properties to set
                 * @returns MapTileBatch instance
                 */
                public static create(properties?: codescalpel.map.v1.IMapTileBatch): codescalpel.map.v1.MapTileBatch;

                /**
                 * Encodes the specified MapTileBatch message. Does not implicitly {@link codescalpel.map.v1.MapTileBatch.verify|verify} messages.
                 * @param message MapTileBatch message or plain object to encode
                 * @param [writer] Writer to encode to
                 * @returns Writer
                 */
                public static encode(message: codescalpel.map.v1.IMapTileBatch, writer?: $protobuf.Writer): $protobuf.Writer;

                /**
                 * Encodes the specified MapTileBatch message, length delimited. Does not implicitly {@link codescalpel.map.v1.MapTileBatch.verify|verify} messages.
                 * @param message MapTileBatch message or plain object to encode
                 * @param [writer] Writer to encode to
                 * @returns Writer
                 */
                public static encodeDelimited(message: codescalpel.map.v1.IMapTileBatch, writer?: $protobuf.Writer): $protobuf.Writer;

                /**
                 * Decodes a MapTileBatch message from the specified reader or buffer.
                 * @param reader Reader or buffer to decode from
                 * @param [length] Message length if known beforehand
                 * @returns MapTileBatch
                 * @throws {Error} If the payload is not a reader or valid buffer
                 * @throws {$protobuf.util.ProtocolError} If required fields are missing
                 */
                public static decode(reader: ($protobuf.Reader|Uint8Array), length?: number): codescalpel.map.v1.MapTileBatch;

                /**
                 * Decodes a MapTileBatch message from the specified reader or buffer, length delimited.
                 * @param reader Reader or buffer to decode from
                 * @returns MapTileBatch
                 * @throws {Error} If the payload is not a reader or valid buffer
                 * @throws {$protobuf.util.ProtocolError} If required fields are missing
                 */
                public static decodeDelimited(reader: ($protobuf.Reader|Uint8Array)): codescalpel.map.v1.MapTileBatch;

                /**
                 * Verifies a MapTileBatch message.
                 * @param message Plain object to verify
                 * @returns `null` if valid, otherwise the reason why it is not
                 */
                public static verify(message: { [k: string]: any }): (string|null);

                /**
                 * Creates a MapTileBatch message from a plain object. Also converts values to their respective internal types.
                 * @param object Plain object
                 * @returns MapTileBatch
                 */
                public static fromObject(object: { [k: string]: any }): codescalpel.map.v1.MapTileBatch;

                /**
                 * Creates a plain object from a MapTileBatch message. Also converts values to other types if specified.
                 * @param message MapTileBatch
                 * @param [options] Conversion options
                 * @returns Plain object
                 */
                public static toObject(message: codescalpel.map.v1.MapTileBatch, options?: $protobuf.IConversionOptions): { [k: string]: any };

                /**
                 * Converts this MapTileBatch to JSON.
                 * @returns JSON object
                 */
                public toJSON(): { [k: string]: any };

                /**
                 * Gets the default type url for MapTileBatch
                 * @param [typeUrlPrefix] your custom typeUrlPrefix(default "type.googleapis.com")
                 * @returns The default type url
                 */
                public static getTypeUrl(typeUrlPrefix?: string): string;
            }

            /** Properties of a MapTile. */
            interface IMapTile {

                /** MapTile projectId */
                projectId?: (string|null);

                /** MapTile layoutVersion */
                layoutVersion?: (string|null);

                /** MapTile lod */
                lod?: (number|null);

                /** MapTile cellX */
                cellX?: (number|null);

                /** MapTile cellY */
                cellY?: (number|null);

                /** MapTile cards */
                cards?: (codescalpel.map.v1.ICardColumns|null);

                /** MapTile edges */
                edges?: (codescalpel.map.v1.IEdgeColumns|null);

                /** MapTile labels */
                labels?: (codescalpel.map.v1.ILabelSet|null);
            }

            /** Represents a MapTile. */
            class MapTile implements IMapTile {

                /**
                 * Constructs a new MapTile.
                 * @param [properties] Properties to set
                 */
                constructor(properties?: codescalpel.map.v1.IMapTile);

                /** MapTile projectId. */
                public projectId: string;

                /** MapTile layoutVersion. */
                public layoutVersion: string;

                /** MapTile lod. */
                public lod: number;

                /** MapTile cellX. */
                public cellX: number;

                /** MapTile cellY. */
                public cellY: number;

                /** MapTile cards. */
                public cards?: (codescalpel.map.v1.ICardColumns|null);

                /** MapTile edges. */
                public edges?: (codescalpel.map.v1.IEdgeColumns|null);

                /** MapTile labels. */
                public labels?: (codescalpel.map.v1.ILabelSet|null);

                /**
                 * Creates a new MapTile instance using the specified properties.
                 * @param [properties] Properties to set
                 * @returns MapTile instance
                 */
                public static create(properties?: codescalpel.map.v1.IMapTile): codescalpel.map.v1.MapTile;

                /**
                 * Encodes the specified MapTile message. Does not implicitly {@link codescalpel.map.v1.MapTile.verify|verify} messages.
                 * @param message MapTile message or plain object to encode
                 * @param [writer] Writer to encode to
                 * @returns Writer
                 */
                public static encode(message: codescalpel.map.v1.IMapTile, writer?: $protobuf.Writer): $protobuf.Writer;

                /**
                 * Encodes the specified MapTile message, length delimited. Does not implicitly {@link codescalpel.map.v1.MapTile.verify|verify} messages.
                 * @param message MapTile message or plain object to encode
                 * @param [writer] Writer to encode to
                 * @returns Writer
                 */
                public static encodeDelimited(message: codescalpel.map.v1.IMapTile, writer?: $protobuf.Writer): $protobuf.Writer;

                /**
                 * Decodes a MapTile message from the specified reader or buffer.
                 * @param reader Reader or buffer to decode from
                 * @param [length] Message length if known beforehand
                 * @returns MapTile
                 * @throws {Error} If the payload is not a reader or valid buffer
                 * @throws {$protobuf.util.ProtocolError} If required fields are missing
                 */
                public static decode(reader: ($protobuf.Reader|Uint8Array), length?: number): codescalpel.map.v1.MapTile;

                /**
                 * Decodes a MapTile message from the specified reader or buffer, length delimited.
                 * @param reader Reader or buffer to decode from
                 * @returns MapTile
                 * @throws {Error} If the payload is not a reader or valid buffer
                 * @throws {$protobuf.util.ProtocolError} If required fields are missing
                 */
                public static decodeDelimited(reader: ($protobuf.Reader|Uint8Array)): codescalpel.map.v1.MapTile;

                /**
                 * Verifies a MapTile message.
                 * @param message Plain object to verify
                 * @returns `null` if valid, otherwise the reason why it is not
                 */
                public static verify(message: { [k: string]: any }): (string|null);

                /**
                 * Creates a MapTile message from a plain object. Also converts values to their respective internal types.
                 * @param object Plain object
                 * @returns MapTile
                 */
                public static fromObject(object: { [k: string]: any }): codescalpel.map.v1.MapTile;

                /**
                 * Creates a plain object from a MapTile message. Also converts values to other types if specified.
                 * @param message MapTile
                 * @param [options] Conversion options
                 * @returns Plain object
                 */
                public static toObject(message: codescalpel.map.v1.MapTile, options?: $protobuf.IConversionOptions): { [k: string]: any };

                /**
                 * Converts this MapTile to JSON.
                 * @returns JSON object
                 */
                public toJSON(): { [k: string]: any };

                /**
                 * Gets the default type url for MapTile
                 * @param [typeUrlPrefix] your custom typeUrlPrefix(default "type.googleapis.com")
                 * @returns The default type url
                 */
                public static getTypeUrl(typeUrlPrefix?: string): string;
            }
        }
    }
}
