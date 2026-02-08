import { createLogger } from '../../shared/utils/logger.js';
import { readFileSync } from 'fs';
import { join } from 'path';

const logger = createLogger('previas-service');

export interface Previa {
    id: number;
    imageBase64: string;
    description: string;
}

export class PreviasService {
    private previas: Previa[] = [];
    private currentIndex: number = 0;

    constructor() {
        this.loadPrevias();
    }

    /**
     * Load previas from the previas.md file
     */
    private loadPrevias(): void {
        try {
            // Path to previas.md (in project root)
            const previasPath = join(process.cwd(), 'previas.md');

            const content = readFileSync(previasPath, 'utf-8');
            const lines = content.split('\n');

            // First pass: collect all images
            const images = new Map<number, string>();
            const descriptions = new Map<number, string>();

            for (const line of lines) {
                const trimmedLine = line.trim();

                // Match img_N=<base64>
                const imgMatch = trimmedLine.match(/^img_(\d+)=(.+)$/);
                if (imgMatch) {
                    const id = parseInt(imgMatch[1], 10);
                    images.set(id, imgMatch[2]);
                    continue;
                }

                // Match desc_N=<description>
                const descMatch = trimmedLine.match(/^desc_(\d+)=(.+)$/);
                if (descMatch) {
                    const id = parseInt(descMatch[1], 10);
                    descriptions.set(id, descMatch[2]);
                }
            }

            // Second pass: create previas from collected data
            for (const [id, imageBase64] of images) {
                const description = descriptions.get(id) || `Foto sensual número ${id}`;
                this.previas.push({
                    id,
                    imageBase64,
                    description
                });
            }

            // Sort by ID
            this.previas.sort((a, b) => a.id - b.id);

            logger.info('Previas loaded successfully', { count: this.previas.length });
        } catch (error: any) {
            logger.error('Error loading previas', { error: error.message });
        }
    }

    /**
     * Get the next previa in sequence (round-robin)
     */
    getNextPrevia(): Previa | null {
        if (this.previas.length === 0) {
            logger.warn('No previas available');
            return null;
        }

        const previa = this.previas[this.currentIndex];
        this.currentIndex = (this.currentIndex + 1) % this.previas.length;

        logger.info('Getting next previa', {
            id: previa.id,
            currentIndex: this.currentIndex,
            totalPrevias: this.previas.length
        });

        return previa;
    }

    /**
     * Get a specific previa by ID
     */
    getPreviaById(id: number): Previa | null {
        const previa = this.previas.find(p => p.id === id);
        if (!previa) {
            logger.warn('Previa not found', { id });
            return null;
        }
        return previa;
    }

    /**
     * Get the total number of previas
     */
    getTotalPrevias(): number {
        return this.previas.length;
    }

    /**
     * Get a random previa
     */
    getRandomPrevia(): Previa | null {
        if (this.previas.length === 0) {
            logger.warn('No previas available');
            return null;
        }

        const randomIndex = Math.floor(Math.random() * this.previas.length);
        return this.previas[randomIndex];
    }
}

// Singleton instance
let serviceInstance: PreviasService | null = null;

export function getPreviasService(): PreviasService {
    if (!serviceInstance) {
        serviceInstance = new PreviasService();
    }
    return serviceInstance;
}
