Deno.serve(async (req) => {
    const corsHeaders = {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
        'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
        'Access-Control-Max-Age': '86400',
    };

    if (req.method === 'OPTIONS') {
        return new Response(null, { status: 200, headers: corsHeaders });
    }

    try {
        const stripeSecretKey = Deno.env.get('STRIPE_SECRET_KEY');
        if (!stripeSecretKey) {
            throw new Error('Stripe secret key not configured');
        }

        const { successUrl, cancelUrl } = await req.json();

        // Product: Stimulating Growth Serum - $20.00 + $5.99 shipping
        const lineItems = [
            {
                price_data: {
                    currency: 'usd',
                    product_data: {
                        name: 'Stimulating Growth Serum (4oz)',
                        description: 'Divine luxury haircare formulated for ethnic hair. Promotes rapid growth, strengthens follicles, restores shine.',
                        images: ['https://tiobqdtykjnwkfqthsla.supabase.co/storage/v1/object/public/assets/product-serum.png'],
                    },
                    unit_amount: 2000, // $20.00 in cents
                },
                quantity: 1,
            },
            {
                price_data: {
                    currency: 'usd',
                    product_data: {
                        name: 'Shipping',
                        description: 'Standard shipping (3-5 business days)',
                    },
                    unit_amount: 599, // $5.99 in cents
                },
                quantity: 1,
            },
        ];

        // Create Stripe checkout session
        const params = new URLSearchParams();
        params.append('mode', 'payment');
        params.append('success_url', successUrl || 'https://example.com/success');
        params.append('cancel_url', cancelUrl || 'https://example.com/cancel');
        params.append('shipping_address_collection[allowed_countries][]', 'US');
        params.append('customer_creation', 'always');
        
        // Add line items
        lineItems.forEach((item, index) => {
            params.append(`line_items[${index}][price_data][currency]`, item.price_data.currency);
            params.append(`line_items[${index}][price_data][product_data][name]`, item.price_data.product_data.name);
            params.append(`line_items[${index}][price_data][product_data][description]`, item.price_data.product_data.description);
            if (item.price_data.product_data.images) {
                item.price_data.product_data.images.forEach((img, imgIndex) => {
                    params.append(`line_items[${index}][price_data][product_data][images][${imgIndex}]`, img);
                });
            }
            params.append(`line_items[${index}][price_data][unit_amount]`, item.price_data.unit_amount.toString());
            params.append(`line_items[${index}][quantity]`, item.quantity.toString());
        });

        // Metadata
        params.append('metadata[business]', 'House of Chanan');
        params.append('metadata[product]', 'Stimulating Growth Serum');
        params.append('payment_intent_data[metadata][business]', 'House of Chanan');

        const stripeResponse = await fetch('https://api.stripe.com/v1/checkout/sessions', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${stripeSecretKey}`,
                'Content-Type': 'application/x-www-form-urlencoded',
            },
            body: params.toString(),
        });

        if (!stripeResponse.ok) {
            const errorData = await stripeResponse.text();
            console.error('Stripe API error:', errorData);
            throw new Error(`Stripe API error: ${errorData}`);
        }

        const session = await stripeResponse.json();

        return new Response(JSON.stringify({ 
            data: { 
                url: session.url,
                sessionId: session.id 
            } 
        }), {
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });

    } catch (error) {
        console.error('Checkout session error:', error);
        return new Response(JSON.stringify({ 
            error: { 
                code: 'CHECKOUT_FAILED', 
                message: error.message 
            } 
        }), {
            status: 500,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
    }
});
